import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const AcceptInviteSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i).transform((value) => value.toLowerCase()),
})

type AcceptInvitationResult = {
  org_id?: string
  error?: string
  already_member?: boolean
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = AcceptInviteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid invitation token' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('accept_invitation', {
    invite_token: parsed.data.token,
  })

  if (error) {
    console.error('Invitation acceptance failed:', error.message)
    return NextResponse.json({ error: 'Unable to accept invitation' }, { status: 500 })
  }

  const result = data as AcceptInvitationResult | null
  if (result?.error) {
    const status = result.error === 'unauthorized' ? 401 : result.error === 'email_not_verified' ? 403 : 400
    return NextResponse.json({ error: result.error }, { status })
  }

  if (!result?.org_id) {
    return NextResponse.json({ error: 'Invitation could not be accepted' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    org_id: result.org_id,
    already_member: Boolean(result.already_member),
  })
}
