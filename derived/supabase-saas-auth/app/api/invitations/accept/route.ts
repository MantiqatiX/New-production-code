import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const AcceptInvitationSchema = z.object({
  token: z.string().min(32).max(128),
})

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = AcceptInvitationSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid invitation token' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('accept_invitation', {
    invite_token: parsed.data.token,
  })

  if (error) {
    console.error('Invitation acceptance RPC failed:', error)
    return NextResponse.json({ error: 'Unable to accept invitation' }, { status: 500 })
  }

  const result = data as { error?: string; org_id?: string } | null
  if (result?.error) {
    const status = result.error === 'unauthorized' ? 401 : 400
    return NextResponse.json({ error: result.error }, { status })
  }

  if (!result?.org_id) {
    return NextResponse.json({ error: 'Invalid invitation response' }, { status: 500 })
  }

  return NextResponse.json({ success: true, org_id: result.org_id })
}
