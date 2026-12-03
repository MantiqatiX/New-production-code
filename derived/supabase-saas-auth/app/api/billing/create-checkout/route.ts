import { noStoreJson } from '@/lib/http'
import { isSafeCheckoutReturnUrl, isStripeCheckoutUrl, parseCheckoutClaim } from '@/lib/billing/checkout-claims'
import Stripe from 'stripe'
import { randomUUID } from 'node:crypto'
import { createAdminClient, createClient } from '@/lib/supabase/server'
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
    return noStoreJson({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return noStoreJson({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = CheckoutSchema.safeParse(body)
  if (!parsed.success) {
    return noStoreJson({ error: 'Invalid request' }, { status: 400 })
  }

  const { priceId, orgId } = parsed.data
  const plan = configuredPrices.get(priceId)
  if (!plan) {
    return noStoreJson({ error: 'Unsupported subscription plan' }, { status: 400 })
  }

  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError) {
    console.error('Checkout membership lookup failed:', membershipError)
    return noStoreJson({ error: 'Unable to verify organization access' }, { status: 500 })
  }

  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return noStoreJson({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id, status')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })

  if (subscriptionError) {
    console.error('Checkout subscription lookup failed:', subscriptionError)
    return noStoreJson({ error: 'Unable to load billing customer' }, { status: 500 })
  }

  const subscription = subscriptions?.find((item) => item.stripe_customer_id) ?? null
  const hasManageableSubscription = subscriptions?.some((item) =>
    ['trialing', 'active', 'past_due', 'incomplete'].includes(item.status)
  ) ?? false

  if (hasManageableSubscription) {
    return noStoreJson(
      { error: 'An existing subscription must be managed from the billing portal.' },
      { status: 409 }
    )
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY
  if (!appUrl || !stripeSecretKey) {
    return noStoreJson({ error: 'Billing is not configured' }, { status: 503 })
  }

  let successUrl: string
  let cancelUrl: string
  try {
    const appBaseUrl = new URL(appUrl)
    successUrl = new URL('/billing?success=1', appBaseUrl).toString()
    cancelUrl = new URL('/billing', appBaseUrl).toString()
  } catch {
    return noStoreJson({ error: 'Billing return URL is invalid' }, { status: 503 })
  }

  if (!isSafeCheckoutReturnUrl(successUrl) || !isSafeCheckoutReturnUrl(cancelUrl)) {
    return noStoreJson({ error: 'Billing return URL must use HTTPS' }, { status: 503 })
  }

  const admin = createAdminClient()
  const leaseToken = randomUUID()
  const { data: rawClaim, error: claimError } = await admin.rpc(
    'claim_checkout_attempt',
    {
      p_org_id: orgId,
      p_plan: plan,
      p_price_id: priceId,
      p_stripe_customer_id: subscription?.stripe_customer_id ?? null,
      p_success_url: successUrl,
      p_cancel_url: cancelUrl,
      p_lease_token: leaseToken,
    }
  )

  if (claimError) {
    console.error('Unable to claim checkout attempt:', claimError)
    return noStoreJson({ error: 'Unable to reserve checkout session' }, { status: 503 })
  }

  const claim = parseCheckoutClaim(rawClaim)
  if (!claim) {
    console.error('Checkout claim returned an invalid response')
    return noStoreJson({ error: 'Invalid checkout reservation response' }, { status: 503 })
  }

  if (claim.status === 'ready') {
    return noStoreJson({ url: claim.checkoutUrl, reused: true })
  }

  if (claim.status === 'in_progress') {
    return noStoreJson(
      { error: 'Checkout creation is already in progress. Retry shortly.' },
      { status: 409 }
    )
  }

  if (claim.status === 'conflict') {
    return noStoreJson(
      { error: 'A different checkout session is already active for this organization.' },
      { status: 409 }
    )
  }

  try {
    const stripe = new Stripe(stripeSecretKey)
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'subscription',
        payment_method_types: ['card'],
        customer: claim.stripeCustomerId ?? undefined,
        line_items: [{ price: priceId, quantity: 1 }],
        client_reference_id: orgId,
        success_url: claim.successUrl,
        cancel_url: claim.cancelUrl,
        subscription_data: { metadata: { org_id: orgId, plan } },
        allow_promotion_codes: true,
      },
      { idempotencyKey: claim.idempotencyKey }
    )

    if (!session.url || !isStripeCheckoutUrl(session.url)) {
      console.error('Stripe returned an unexpected Checkout URL')
      return noStoreJson({ error: 'Unable to create checkout session' }, { status: 502 })
    }

    const sessionExpiresAt = new Date(session.expires_at * 1000).toISOString()
    const { data: completed, error: completionError } = await admin.rpc(
      'complete_checkout_attempt',
      {
        p_attempt_id: claim.attemptId,
        p_lease_token: claim.leaseToken,
        p_session_id: session.id,
        p_checkout_url: session.url,
        p_session_expires_at: sessionExpiresAt,
      }
    )

    if (completionError || completed !== true) {
      // Do not mint a new Stripe idempotency key here. A retry after the lease
      // expires reuses the same key and recovers the same Session from Stripe.
      console.error('Unable to persist Checkout Session:', completionError)
      return noStoreJson({ error: 'Checkout session is being finalized. Retry shortly.' }, { status: 503 })
    }

    return noStoreJson({ url: session.url, reused: false })
  } catch (error) {
    // Keep the durable attempt in "creating". Once its short lease expires,
    // another request can safely retry the identical Stripe request with the
    // same idempotency key, covering ambiguous network failures after creation.
    console.error('Stripe checkout creation failed:', error)
    return noStoreJson({ error: 'Unable to create checkout session. Retry shortly.' }, { status: 502 })
  }
}
