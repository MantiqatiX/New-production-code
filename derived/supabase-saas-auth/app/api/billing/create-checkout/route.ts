import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const CheckoutSchema = z.object({
  priceId: z.string().min(1).max(255),
  orgId: z.string().uuid(),
})

const priceEntries: Array<[string | undefined, string]> = [
  [process.env.STRIPE_PRICE_STARTER_MONTHLY, 'starter'],
  [process.env.STRIPE_PRICE_STARTER_ANNUAL, 'starter'],
  [process.env.STRIPE_PRICE_PRO_MONTHLY, 'pro'],
  [process.env.STRIPE_PRICE_PRO_ANNUAL, 'pro'],
]
const configuredPrices = new Map<string, string>(
  priceEntries.filter((entry): entry is [string, string] =>
    typeof entry[0] === 'string' && entry[0].length > 0
  )
)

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

  const parsed = CheckoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const { priceId, orgId } = parsed.data
  const plan = configuredPrices.get(priceId)
  if (!plan) {
    return NextResponse.json({ error: 'Unsupported subscription plan' }, { status: 400 })
  }

  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError) {
    console.error('Checkout membership lookup failed:', membershipError)
    return NextResponse.json({ error: 'Unable to verify organization access' }, { status: 500 })
  }

  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id, status')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })

  if (subscriptionError) {
    console.error('Checkout subscription lookup failed:', subscriptionError)
    return NextResponse.json({ error: 'Unable to load billing customer' }, { status: 500 })
  }

  const subscription = subscriptions?.find((item) => item.stripe_customer_id) ?? null
  const hasManageableSubscription = subscriptions?.some((item) =>
    ['trialing', 'active', 'past_due', 'incomplete'].includes(item.status)
  ) ?? false

  if (hasManageableSubscription) {
    return NextResponse.json(
      { error: 'An existing subscription must be managed from the billing portal.' },
      { status: 409 }
    )
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY
  if (!appUrl || !stripeSecretKey) {
    return NextResponse.json({ error: 'Billing is not configured' }, { status: 503 })
  }

  try {
    const stripe = new Stripe(stripeSecretKey)
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      customer: subscription?.stripe_customer_id ?? undefined,
      customer_email: subscription?.stripe_customer_id ? undefined : user.email,
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: orgId,
      success_url: appUrl + '/billing?success=1',
      cancel_url: appUrl + '/billing',
      subscription_data: { metadata: { org_id: orgId, plan } },
      allow_promotion_codes: true,
    })

    if (!session.url) {
      return NextResponse.json({ error: 'Unable to create checkout session' }, { status: 502 })
    }

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Stripe checkout creation failed:', error)
    return NextResponse.json({ error: 'Unable to create checkout session' }, { status: 502 })
  }
}
