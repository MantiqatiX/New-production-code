import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const CheckoutSchema = z.object({
  priceId: z.string().min(1).max(255),
  orgId: z.string().uuid(),
})

function getAllowedPriceIds(): Set<string> {
  return new Set([
    process.env.STRIPE_PRICE_STARTER_MONTHLY,
    process.env.STRIPE_PRICE_STARTER_ANNUAL,
    process.env.STRIPE_PRICE_PRO_MONTHLY,
    process.env.STRIPE_PRICE_PRO_ANNUAL,
  ].filter((value): value is string => Boolean(value)))
}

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
  if (!secretKey) {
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

  const parsed = CheckoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const { priceId, orgId } = parsed.data
  if (!getAllowedPriceIds().has(priceId)) {
    return NextResponse.json({ error: 'Unknown or unavailable plan price' }, { status: 400 })
  }

  const appUrl = getAppUrl()
  if (!appUrl) {
    return NextResponse.json({ error: 'Application URL is not configured' }, { status: 503 })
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

  const { data: openSubscription, error: activeSubscriptionError } = await supabase
    .from('subscriptions')
    .select('stripe_subscription_id')
    .eq('org_id', orgId)
    .in('status', ['trialing', 'active', 'past_due', 'incomplete', 'unpaid', 'paused'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (activeSubscriptionError) {
    return NextResponse.json({ error: 'Unable to load billing account' }, { status: 500 })
  }
  if (openSubscription) {
    return NextResponse.json(
      { error: 'An existing subscription is present. Use the billing portal to change or manage it.' },
      { status: 409 }
    )
  }

  // Reuse the latest Stripe customer even when the previous subscription ended.
  const { data: customerRecord, error: customerError } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (customerError) {
    return NextResponse.json({ error: 'Unable to load billing customer' }, { status: 500 })
  }

  try {
    const stripe = new Stripe(secretKey)
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      customer: customerRecord?.stripe_customer_id ?? undefined,
      customer_email: customerRecord?.stripe_customer_id ? undefined : user.email ?? undefined,
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: orgId,
      success_url: `${appUrl}/dashboard/billing?success=1`,
      cancel_url: `${appUrl}/dashboard/billing`,
      subscription_data: {
        metadata: { org_id: orgId },
      },
      allow_promotion_codes: true,
    })

    if (!session.url) {
      return NextResponse.json({ error: 'Stripe did not return a checkout URL' }, { status: 502 })
    }

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Stripe checkout creation failed:', error)
    return NextResponse.json({ error: 'Unable to create checkout session' }, { status: 502 })
  }
}
