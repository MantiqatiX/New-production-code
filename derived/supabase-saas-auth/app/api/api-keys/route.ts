import { noStoreJson } from '@/lib/http'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { createHash, randomBytes } from 'crypto'

const ApiKeyScopeSchema = z.enum([
  'identity:read',
  'team:read',
  'billing:read',
  'api_keys:manage',
])

const CreateKeySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  org_id: z.string().uuid(),
  scopes: z.array(ApiKeyScopeSchema).min(1).max(4).default(['identity:read']),
  expires_in_days: z.number().int().min(1).max(365).optional(),
})

const OrgIdSchema = z.string().uuid()
const RevokeKeySchema = z.object({ id: z.string().uuid() })

// GET /api/api-keys?org_id=xxx — list keys for an org (prefixes only, not full keys)
export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return noStoreJson({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const orgId = searchParams.get('org_id')
  if (!orgId || !OrgIdSchema.safeParse(orgId).success) {
    return noStoreJson({ error: 'A valid org_id is required' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('api_keys')
    .select('id, user_id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at')
    .eq('org_id', orgId)
    .is('revoked_at', null)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('API key listing failed:', error)
    return noStoreJson({ error: 'Unable to load API keys' }, { status: 500 })
  }

  return noStoreJson({ keys: data ?? [] }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
}

// POST /api/api-keys — create a new API key
// Returns the full key ONCE — never stored, only the hash is saved
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return noStoreJson({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try { body = await request.json() } catch {
    return noStoreJson({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = CreateKeySchema.safeParse(body)
  if (!parsed.success) {
    return noStoreJson({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors }, { status: 422 })
  }

  const { name, org_id, scopes, expires_in_days } = parsed.data

  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', org_id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError) {
    console.error('API key membership lookup failed:', membershipError)
    return noStoreJson({ error: 'Unable to verify organization access' }, { status: 500 })
  }

  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return noStoreJson({ error: 'Insufficient permissions' }, { status: 403 })
  }

  // Generate a high-entropy key. Only its SHA-256 digest is persisted.
  const rawKey = 'sk_' + randomBytes(32).toString('hex')
  const keyHash = createHash('sha256').update(rawKey).digest('hex')
  const keyPrefix = rawKey.slice(0, 11) + '...'

  const expiresAt = expires_in_days
    ? new Date(Date.now() + expires_in_days * 86_400_000).toISOString()
    : null

  // RLS is enforced at insert time, even if membership changes after the lookup.
  const { data, error } = await supabase
    .from('api_keys')
    .insert({ org_id, user_id: user.id, name, key_hash: keyHash, key_prefix: keyPrefix, scopes, expires_at: expiresAt })
    .select('id, name, key_prefix, scopes, expires_at, created_at')
    .single()

  if (error) {
    console.error('API key creation failed:', error)
    return noStoreJson({ error: 'Unable to create API key' }, { status: 500 })
  }

  return noStoreJson(
    { key: rawKey, meta: data },
    { status: 201, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
  )
}

// DELETE /api/api-keys — revoke a key
export async function DELETE(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return noStoreJson({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return noStoreJson({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = RevokeKeySchema.safeParse(body)
  if (!parsed.success) {
    return noStoreJson({ error: 'A valid API key id is required' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', parsed.data.id)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('API key revocation failed:', error)
    return noStoreJson({ error: 'Unable to revoke API key' }, { status: 500 })
  }

  if (!data) {
    return noStoreJson({ error: 'API key not found or you cannot revoke it' }, { status: 404 })
  }

  return noStoreJson({ success: true }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
}
