import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const PortalSchema = z.object({ orgId: z.string().uuid() })

function getAppUrl(): string | null {
  try {
    const value = process.env.NEXT_PUBLIC_APP_URL
    if (!value) return null
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.origin
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const secretKey = process.env.STRIPE_SECRET_KEY
  const appUrl = getAppUrl()
  if (!secretKey || !appUrl) {
    return NextResponse.json({ error: 'Billing is not configured' }, { status: 503 })
  }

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

  const parsed = PortalSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid organization' }, { status: 400 })
  }

  const { orgId } = parsed.data
  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError || !membership || !['owner', 'admin'].includes(membership.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: subscription, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id')
    .eq('org_id', orgId)
    .in('status', ['trialing', 'active', 'past_due', 'incomplete', 'unpaid', 'paused'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (subscriptionError) {
    return NextResponse.json({ error: 'Unable to load billing account' }, { status: 500 })
  }
  if (!subscription?.stripe_customer_id) {
    return NextResponse.json({ error: 'No billing customer exists for this organization' }, { status: 404 })
  }

  try {
    const stripe = new Stripe(secretKey)
    const portal = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id,
      return_url: `${appUrl}/dashboard/billing`,
    })
    return NextResponse.json({ url: portal.url })
  } catch (error) {
    console.error('Stripe portal creation failed:', error)
    return NextResponse.json({ error: 'Unable to create billing portal session' }, { status: 502 })
  }
}
