import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase/server'
import { resolveSubscriptionOrgId } from '@/lib/billing/resolve-org-id.mjs'

const VALID_SUBSCRIPTION_STATUSES = new Set([
  'trialing', 'active', 'past_due', 'canceled',
  'incomplete', 'incomplete_expired', 'unpaid', 'paused',
])

function getStripe(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY is not configured')
  return new Stripe(secretKey)
}

function getPlanFromPriceId(priceId: string | undefined): string {
  if (!priceId) throw new Error('Subscription has no price')
  const prices: Array<[string | undefined, string]> = [
    [process.env.STRIPE_PRICE_STARTER_MONTHLY, 'starter'],
    [process.env.STRIPE_PRICE_STARTER_ANNUAL, 'starter'],
    [process.env.STRIPE_PRICE_PRO_MONTHLY, 'pro'],
    [process.env.STRIPE_PRICE_PRO_ANNUAL, 'pro'],
  ]
  const plan = new Map(prices.filter((p): p is [string, string] => Boolean(p[0]))).get(priceId)
  if (!plan) throw new Error('Stripe subscription contains an unconfigured price')
  return plan
}

function normalizeSubscriptionStatus(status: Stripe.Subscription.Status): string {
  if (!VALID_SUBSCRIPTION_STATUSES.has(status)) {
    throw new Error(`Unsupported Stripe subscription status: ${status}`)
  }
  return status
}

export async function POST(request: Request) {
  const signature = request.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!signature) return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  if (!webhookSecret || !process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 })
  }

  const rawBody = await request.text()
  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (error) {
    console.error('Stripe webhook signature verification failed:', error)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const now = new Date()
  const nowIso = now.toISOString()
  const staleBefore = new Date(now.getTime() - 5 * 60 * 1000).toISOString()

  const { error: claimError } = await supabase
    .from('stripe_webhook_events')
    .insert({
      event_id: event.id,
      event_type: event.type,
      status: 'processing',
      processing_started_at: nowIso,
    })

  if (claimError) {
    if (claimError.code !== '23505') {
      console.error('Unable to claim Stripe event:', claimError.message)
      return NextResponse.json({ error: 'Unable to record webhook event' }, { status: 500 })
    }

    const { data: priorEvent, error: lookupError } = await supabase
      .from('stripe_webhook_events')
      .select('status, attempts, processing_started_at')
      .eq('event_id', event.id)
      .maybeSingle()

    if (lookupError || !priorEvent) {
      return NextResponse.json({ error: 'Unable to inspect webhook event' }, { status: 500 })
    }
    if (priorEvent.status === 'processed') {
      return NextResponse.json({ received: true, duplicate: true })
    }

    let retry = supabase
      .from('stripe_webhook_events')
      .update({
        status: 'processing',
        processing_started_at: nowIso,
        attempts: (priorEvent.attempts ?? 1) + 1,
        last_error: null,
      })
      .eq('event_id', event.id)
      .eq('status', priorEvent.status)

    if (priorEvent.status === 'processing') {
      if (!priorEvent.processing_started_at || priorEvent.processing_started_at > staleBefore) {
        return NextResponse.json({ error: 'Event is already being processed' }, { status: 409 })
      }
      retry = retry.lt('processing_started_at', staleBefore)
    } else if (priorEvent.status !== 'failed') {
      return NextResponse.json({ error: 'Event cannot be reclaimed' }, { status: 409 })
    }

    const { data: retryClaim, error: retryError } = await retry.select('event_id').maybeSingle()
    if (retryError || !retryClaim) {
      return NextResponse.json({ error: 'Event retry is already claimed' }, { status: 409 })
    }
  }

  try {
    const stripe = getStripe()

    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session
        if (
          session.mode === 'subscription' &&
          session.subscription &&
          (event.type !== 'checkout.session.completed' ||
            session.payment_status === 'paid' ||
            session.payment_status === 'no_payment_required')
        ) {
          const subscriptionId = typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription.id
          const subscription = await stripe.subscriptions.retrieve(subscriptionId)
          await upsertSubscription(supabase, subscription, session.client_reference_id)
        }
        break
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice
        const subscriptionId = typeof invoice.subscription === 'string'
          ? invoice.subscription
          : invoice.subscription?.id
        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId)
          await upsertSubscription(supabase, subscription)
        }
        break
      }

      case 'customer.subscription.updated': {
        await upsertSubscription(supabase, event.data.object as Stripe.Subscription)
        break
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        const { error } = await supabase
          .from('subscriptions')
          .update({ status: 'canceled', cancel_at_period_end: false })
          .eq('stripe_subscription_id', subscription.id)
        if (error) throw error
        break
      }

      default:
        break
    }

    const { error: completeError } = await supabase
      .from('stripe_webhook_events')
      .update({
        status: 'processed',
        processing_started_at: null,
        processed_at: new Date().toISOString(),
        last_error: null,
      })
      .eq('event_id', event.id)

    if (completeError) throw completeError
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error(`Stripe event processing failed (${event.type}):`, error)
    const message = error instanceof Error ? error.message.slice(0, 1000) : 'Unknown processing error'
    await supabase
      .from('stripe_webhook_events')
      .update({
        status: 'failed',
        processing_started_at: null,
        last_error: message,
      })
      .eq('event_id', event.id)

    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}

async function upsertSubscription(
  supabase: ReturnType<typeof createAdminClient>,
  subscription: Stripe.Subscription,
  requestedOrgId?: string | null
) {
  const { data: existing, error: lookupError } = await supabase
    .from('subscriptions')
    .select('org_id')
    .eq('stripe_subscription_id', subscription.id)
    .maybeSingle()
  if (lookupError) throw lookupError

  // The database binding is authoritative for an existing subscription.
  // Metadata and checkout references must agree; neither may move a subscription
  // from one tenant to another when a later or replayed event is received.
  const orgId = resolveSubscriptionOrgId({
    existingOrgId: existing?.org_id,
    metadataOrgId: subscription.metadata?.org_id,
    checkoutOrgId: requestedOrgId,
  })

  const plan = getPlanFromPriceId(subscription.items.data[0]?.price.id)
  const status = normalizeSubscriptionStatus(subscription.status)
  const customerId = typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer.id

  const { error } = await supabase
    .from('subscriptions')
    .upsert({
      org_id: orgId,
      stripe_subscription_id: subscription.id,
      stripe_customer_id: customerId,
      plan,
      status,
      current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
      current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
      cancel_at_period_end: subscription.cancel_at_period_end,
    }, { onConflict: 'stripe_subscription_id' })
  if (error) throw error
}
