import { NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { sendInviteEmail } from '@/lib/email'
import { z } from 'zod'

const InviteSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
  orgId: z.string().uuid(),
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

  const parsed = InviteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid invitation request' }, { status: 400 })
  }

  const { email, role, orgId } = parsed.data

  // Verify permissions with the caller's RLS-scoped client.
  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError) {
    console.error('Invitation membership lookup failed:', membershipError)
    return NextResponse.json({ error: 'Unable to verify organization access' }, { status: 500 })
  }

  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const [{ data: org, error: orgError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from('organizations').select('name').eq('id', orgId).single(),
    supabase.from('profiles').select('full_name, email').eq('id', user.id).single(),
  ])

  if (orgError || !org) {
    console.error('Invitation organization lookup failed:', orgError)
    return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
  }

  if (profileError) {
    console.error('Invitation inviter profile lookup failed:', profileError)
  }

  // Reuse a still-valid pending invitation on retries so an email-provider
  // failure does not create a second live token for the same recipient.
  const { data: existingInvitation, error: existingInvitationError } = await supabase
    .from('invitations')
    .select('id, role')
    .eq('org_id', orgId)
    .eq('email', email)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existingInvitationError) {
    console.error('Pending invitation lookup failed:', existingInvitationError)
    return NextResponse.json({ error: 'Unable to load pending invitation' }, { status: 500 })
  }

  let invitationId = existingInvitation?.id

  if (existingInvitation && existingInvitation.role !== role) {
    const { error: roleUpdateError } = await supabase
      .from('invitations')
      .update({ role, invited_by: user.id })
      .eq('org_id', orgId)
      .eq('id', existingInvitation.id)
      .is('accepted_at', null)

    if (roleUpdateError) {
      console.error('Pending invitation role update failed:', roleUpdateError)
      return NextResponse.json({ error: 'Unable to update pending invitation' }, { status: 500 })
    }
  }

  if (!invitationId) {
    // The insert remains subject to the invitations table's RLS policy.
    // Avoid using the service-role client for a user-authorized operation.
    const { data: invitation, error: invitationError } = await supabase
      .from('invitations')
      .insert({ org_id: orgId, email, role, invited_by: user.id })
      .select('id')
      .single()

    if (invitationError || !invitation) {
      console.error('Invitation insert failed:', invitationError)
      return NextResponse.json({ error: 'Unable to create invitation' }, { status: 500 })
    }

    invitationId = invitation.id
  }

  // Invitation tokens are not readable by browser clients. Retrieve the token
  // with the service-role client only inside this server-side email workflow.
  const adminClient = createAdminClient()
  const { data: storedInvitation, error: tokenError } = await adminClient
    .from('invitations')
    .select('token')
    .eq('id', invitationId)
    .single()

  if (tokenError || !storedInvitation?.token) {
    console.error('Invitation token lookup failed:', tokenError)
    return NextResponse.json({ error: 'Unable to prepare invitation email' }, { status: 500 })
  }

  try {
    const emailResult = await sendInviteEmail({
      to: email,
      invitedByName: profile?.full_name ?? profile?.email ?? user.email ?? 'A team administrator',
      orgName: org.name,
      role,
      token: storedInvitation.token,
    })

    if (emailResult.error) {
      console.error('Invitation email delivery failed:', emailResult.error)
      return NextResponse.json(
        { error: 'Invitation exists, but email delivery failed. Retry to send the pending invitation.' },
        { status: 502 }
      )
    }
  } catch (error) {
    console.error('Invitation email delivery failed:', error)
    return NextResponse.json(
      { error: 'Invitation exists, but email delivery failed. Retry to send the pending invitation.' },
      { status: 502 }
    )
  }

  return NextResponse.json({ success: true })
}
