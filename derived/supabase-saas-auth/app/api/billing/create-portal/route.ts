import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const PortalSchema = z.object({ orgId: z.string().uuid() })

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

  const parsed = PortalSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const { orgId } = parsed.data
  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError) {
    console.error('Billing portal membership lookup failed:', membershipError)
    return NextResponse.json({ error: 'Unable to verify organization access' }, { status: 500 })
  }

  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id, status, created_at')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })

  if (subscriptionError) {
    console.error('Billing portal subscription lookup failed:', subscriptionError)
    return NextResponse.json({ error: 'Unable to load billing customer' }, { status: 500 })
  }

  const subscription =
    subscriptions?.find((item) =>
      Boolean(item.stripe_customer_id) &&
      ['active', 'trialing', 'past_due', 'incomplete'].includes(item.status)
    ) ??
    subscriptions?.find((item) => Boolean(item.stripe_customer_id)) ??
    null

  if (!subscription?.stripe_customer_id) {
    return NextResponse.json({ error: 'No billing customer exists for this organization' }, { status: 404 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY
  if (!appUrl || !stripeSecretKey) {
    return NextResponse.json({ error: 'Billing is not configured' }, { status: 503 })
  }

  try {
    const stripe = new Stripe(stripeSecretKey)
    const portal = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id,
      return_url: appUrl + '/billing',
    })
    return NextResponse.json({ url: portal.url })
  } catch (error) {
    console.error('Stripe billing portal creation failed:', error)
    return NextResponse.json({ error: 'Unable to create billing portal session' }, { status: 502 })
  }
}
