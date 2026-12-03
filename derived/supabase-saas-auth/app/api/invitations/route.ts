import { NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { sendInviteEmail } from '@/lib/email'
import { z } from 'zod'

const InviteSchema = z.object({
  email: z.string().email().transform((value) => value.trim().toLowerCase()),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
  orgId: z.string().uuid(),
})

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

  const parsed = InviteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid invitation details' }, { status: 400 })
  }

  const { email, role, orgId } = parsed.data
  if (email === user.email?.toLowerCase()) {
    return NextResponse.json({ error: 'You are already a member of this workspace' }, { status: 409 })
  }

  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError || !membership || !['owner', 'admin'].includes(membership.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (role === 'admin' && membership.role !== 'owner') {
    return NextResponse.json({ error: 'Only an owner can invite another admin' }, { status: 403 })
  }

  const adminClient = createAdminClient()
  const [{ data: org }, { data: profile }] = await Promise.all([
    adminClient.from('organizations').select('name').eq('id', orgId).maybeSingle(),
    adminClient.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle(),
  ])

  if (!org) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 })
  }

  const { data: existingInvite, error: existingInviteError } = await adminClient
    .from('invitations')
    .select('id')
    .eq('org_id', orgId)
    .eq('email', email)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()

  if (existingInviteError) {
    return NextResponse.json({ error: 'Unable to check existing invitations' }, { status: 500 })
  }
  if (existingInvite) {
    return NextResponse.json({ error: 'An active invitation already exists for this email' }, { status: 409 })
  }

  const { data: invitation, error: insertError } = await adminClient
    .from('invitations')
    .insert({ org_id: orgId, email, role, invited_by: user.id })
    .select('id, token')
    .single()

  if (insertError || !invitation) {
    console.error('Invitation insert failed:', insertError?.message)
    return NextResponse.json({ error: 'Unable to create invitation' }, { status: 500 })
  }

  try {
    const emailResult = await sendInviteEmail({
      to: email,
      invitedByName: profile?.full_name ?? profile?.email ?? 'Someone',
      orgName: org.name,
      role,
      token: invitation.token,
    })

    if (emailResult.error) {
      console.error('Invitation email delivery failed:', emailResult.error.message)
      await adminClient.from('invitations').delete().eq('id', invitation.id)
      return NextResponse.json({ error: 'Invitation email could not be delivered' }, { status: 502 })
    }
  } catch (error) {
    console.error('Invitation email delivery failed:', error)
    await adminClient.from('invitations').delete().eq('id', invitation.id)
    return NextResponse.json({ error: 'Invitation email could not be delivered' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}
