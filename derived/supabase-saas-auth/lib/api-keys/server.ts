import 'server-only'

import { noStoreJson } from '@/lib/http'
import { createAdminClient } from '@/lib/supabase/server'
import { hashApiKey, isApiKeyRecordActive, parseApiKeyAuthorization, parseApiKeyRateLimitResult, type ApiKeyScope } from './core'

export interface ApiKeyPrincipal {
  id: string
  orgId: string
  userId: string
  name: string
  prefix: string
  scopes: ApiKeyScope[]
  rateLimit: {
    limit: number
    remaining: number
  }
}

export type ApiKeyAuthentication =
  | { authenticated: true; principal: ApiKeyPrincipal }
  | { authenticated: false; response: Response }

function unauthorized(): ApiKeyAuthentication {
  return {
    authenticated: false,
    response: noStoreJson(
      { error: 'Unauthorized' },
      {
        status: 401,
        headers: {
          'WWW-Authenticate': 'Bearer realm="api", error="invalid_token"',
        },
      }
    ),
  }
}

/**
 * Authenticate a machine client using a generated sk_ key.
 *
 * The service-role client is used only on the server because browser roles
 * cannot read api_keys.key_hash. The key is never accepted in URLs or cookies.
 */
export async function authenticateApiKey(request: Request): Promise<ApiKeyAuthentication> {
  const rawKey = parseApiKeyAuthorization(request.headers.get('authorization'))
  if (!rawKey) return unauthorized()

  const admin = createAdminClient()
  const keyHash = hashApiKey(rawKey)

  const { data: storedKey, error } = await admin
    .from('api_keys')
    .select('id, org_id, user_id, name, key_prefix, scopes, expires_at, revoked_at')
    .eq('key_hash', keyHash)
    .maybeSingle()

  if (error) {
    console.error('API key authentication lookup failed:', error)
    return {
      authenticated: false,
      response: noStoreJson({ error: 'Authentication service unavailable' }, { status: 503 }),
    }
  }

  if (!storedKey || !isApiKeyRecordActive(storedKey)) return unauthorized()

  // The database-backed fixed window is shared by all application instances.
  // Fail closed if the limiter cannot be reached or returns malformed data.
  const { data: rateLimitData, error: rateLimitError } = await admin.rpc(
    'consume_api_key_rate_limit',
    {
      p_api_key_id: storedKey.id,
      p_limit: 120,
      p_window_seconds: 60,
    }
  )

  if (rateLimitError) {
    console.error('API key rate-limit lookup failed:', rateLimitError)
    return {
      authenticated: false,
      response: noStoreJson({ error: 'Rate-limit service unavailable' }, { status: 503 }),
    }
  }

  const rateLimit = parseApiKeyRateLimitResult(rateLimitData)
  if (!rateLimit) {
    console.error('API key rate-limit RPC returned an invalid response')
    return {
      authenticated: false,
      response: noStoreJson({ error: 'Rate-limit service unavailable' }, { status: 503 }),
    }
  }

  if (!rateLimit.allowed) {
    return {
      authenticated: false,
      response: noStoreJson(
        { error: 'Rate limit exceeded', retry_after_seconds: rateLimit.retryAfterSeconds },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimit.retryAfterSeconds),
            'X-RateLimit-Limit': String(rateLimit.limit),
            'X-RateLimit-Remaining': '0',
          },
        }
      ),
    }
  }

  // Touch only an unrevoked row. The conditional update makes a concurrent
  // revocation win if it commits before this update obtains the row.
  const { data: touched, error: touchError } = await admin
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', storedKey.id)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle()

  if (touchError) {
    console.error('API key usage update failed:', touchError)
    return {
      authenticated: false,
      response: noStoreJson({ error: 'Authentication service unavailable' }, { status: 503 }),
    }
  }

  if (!touched) return unauthorized()

  return {
    authenticated: true,
    principal: {
      id: storedKey.id,
      orgId: storedKey.org_id,
      userId: storedKey.user_id,
      name: storedKey.name,
      prefix: storedKey.key_prefix,
      scopes: storedKey.scopes as ApiKeyScope[],
      rateLimit: {
        limit: rateLimit.limit,
        remaining: rateLimit.remaining,
      },
    },
  }
}
