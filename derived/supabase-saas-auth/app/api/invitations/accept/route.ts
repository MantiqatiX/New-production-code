import { noStoreJson } from '@/lib/http'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const AcceptInvitationSchema = z.object({
  token: z.string().min(32).max(128),
})

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return noStoreJson({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return noStoreJson({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = AcceptInvitationSchema.safeParse(body)
  if (!parsed.success) {
    return noStoreJson({ error: 'Invalid invitation token' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('accept_invitation', {
    invite_token: parsed.data.token,
  })

  if (error) {
    console.error('Invitation acceptance RPC failed:', error)
    return noStoreJson({ error: 'Unable to accept invitation' }, { status: 500 })
  }

  const result = data as { error?: string; org_id?: string } | null
  if (result?.error) {
    const status = result.error === 'unauthorized' ? 401 : 400
    return noStoreJson({ error: result.error }, { status })
  }

  if (!result?.org_id) {
    return noStoreJson({ error: 'Invalid invitation response' }, { status: 500 })
  }

  return noStoreJson({ success: true, org_id: result.org_id })
}
