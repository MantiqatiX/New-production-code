import { randomUUID } from 'node:crypto'
import { noStoreJson } from '@/lib/http'
import Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase/server'
import { z } from 'zod'

const priceEntries: Array<[string | undefined, string]> = [
  [process.env.STRIPE_PRICE_STARTER_MONTHLY, 'starter'],
  [process.env.STRIPE_PRICE_STARTER_ANNUAL, 'starter'],
  [process.env.STRIPE_PRICE_PRO_MONTHLY, 'pro'],
  [process.env.STRIPE_PRICE_PRO_ANNUAL, 'pro'],
]
const PRICE_TO_PLAN = new Map<string, string>(
  priceEntries.filter((entry): entry is [string, string] =>
    typeof entry[0] === 'string' && entry[0].length > 0
  )
)

const STATUS_TO_DATABASE: Record<string, 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete'> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  unpaid: 'past_due',
  paused: 'past_due',
  canceled: 'canceled',
  incomplete: 'incomplete',
  incomplete_expired: 'canceled',
}

const OrganizationIdSchema = z.string().uuid()

export async function POST(request: Request) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return noStoreJson({ error: 'Missing signature' }, { status: 400 })
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY
  if (!webhookSecret || !stripeSecretKey) {
    console.error('Stripe webhook configuration is incomplete')
    return noStoreJson({ error: 'Webhook is not configured' }, { status: 503 })
  }

  const stripe = new Stripe(stripeSecretKey)
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (error) {
    console.error('Stripe webhook signature verification failed:', error)
    return noStoreJson({ error: 'Invalid signature' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const leaseToken = randomUUID()
  const { data: claimed, error: claimError } = await supabase.rpc(
    'claim_stripe_webhook_event',
    { p_event_id: event.id, p_event_type: event.type, p_lease_token: leaseToken }
  )

  if (claimError) {
    console.error('Unable to claim Stripe webhook event:', claimError)
    return noStoreJson({ error: 'Unable to claim webhook event' }, { status: 500 })
  }

  if (claimed === 'processed') {
    // A completed event is safe to acknowledge without repeating its side effects.
    return noStoreJson({ received: true, duplicate: true })
  }

  if (claimed === 'in_progress') {
    // Keep Stripe retrying if the first delivery stalls or crashes before completion.
    return noStoreJson(
      { error: 'Webhook event is already being processed; retry later.' },
      { status: 409 }
    )
  }

  if (claimed !== 'claimed') {
    console.error('Stripe webhook event ID/type conflict:', event.id, event.type)
    return noStoreJson({ error: 'Conflicting webhook event delivery' }, { status: 409 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.mode === 'subscription' && session.subscription) {
          if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
            break
          }

          const subscriptionId =
            typeof session.subscription === 'string' ? session.subscription : session.subscription.id
          const subscription = await stripe.subscriptions.retrieve(subscriptionId)
          const metadataOrgId = subscription.metadata.org_id
          const referenceOrgId = session.client_reference_id

          if (referenceOrgId && metadataOrgId && referenceOrgId !== metadataOrgId) {
            throw new Error('Checkout organization reference does not match subscription metadata')
          }

          await upsertSubscription(supabase, subscription, referenceOrgId ?? metadataOrgId)
        }
        break
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice
        if (invoice.subscription) {
          const subscriptionId =
            typeof invoice.subscription === 'string' ? invoice.subscription : invoice.subscription.id
          const subscription = await stripe.subscriptions.retrieve(subscriptionId)
          await upsertSubscription(supabase, subscription, subscription.metadata.org_id)
        }
        break
      }

      case 'invoice.payment_failed':
      case 'invoice.payment_action_required': {
        const invoice = event.data.object as Stripe.Invoice
        if (invoice.subscription) {
          const subscriptionId =
            typeof invoice.subscription === 'string' ? invoice.subscription : invoice.subscription.id
          const subscription = await stripe.subscriptions.retrieve(subscriptionId)
          await upsertSubscription(supabase, subscription, subscription.metadata.org_id)
        }
        break
      }

      case 'customer.subscription.updated': {
        // Retrieve the current Stripe object instead of trusting a potentially stale,
        // out-of-order event snapshot.
        const eventSubscription = event.data.object as Stripe.Subscription
        const subscription = await stripe.subscriptions.retrieve(eventSubscription.id)
        await upsertSubscription(supabase, subscription, subscription.metadata.org_id)
        break
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        const { data: storedSubscription, error: lookupError } = await supabase
          .from('subscriptions')
          .select('org_id')
          .eq('stripe_subscription_id', subscription.id)
          .maybeSingle()

        if (lookupError) throw lookupError

        const { error } = await supabase
          .from('subscriptions')
          .update({ status: 'canceled', cancel_at_period_end: false })
          .eq('stripe_subscription_id', subscription.id)

        if (error) throw error
        if (storedSubscription?.org_id) {
          await syncOrganizationPlan(supabase, storedSubscription.org_id)
        }
        break
      }

      default:
        // Unknown event types do not affect this application's billing records.
        break
    }

    const { data: completed, error: completionError } = await supabase.rpc(
      'complete_stripe_webhook_event',
      { p_event_id: event.id, p_lease_token: leaseToken }
    )
    if (completionError || completed !== true) {
      throw completionError ?? new Error('Stripe webhook event could not be marked processed')
    }
  } catch (error) {
    const failureMessage = error instanceof Error
      ? error.message
      : 'Unknown Stripe webhook processing error'
    const { error: failureUpdateError } = await supabase.rpc(
      'fail_stripe_webhook_event',
      { p_event_id: event.id, p_lease_token: leaseToken, p_error: failureMessage }
    )
    if (failureUpdateError) {
      console.error('Unable to persist Stripe webhook failure:', failureUpdateError)
    }

    console.error('Error processing Stripe event ' + event.type + ':', error)
    return noStoreJson({ error: 'Webhook processing failed' }, { status: 500 })
  }

  return noStoreJson({ received: true })
}

async function upsertSubscription(
  supabase: ReturnType<typeof createAdminClient>,
  subscription: Stripe.Subscription,
  orgId?: string | null
) {
  const parsedOrgId = OrganizationIdSchema.safeParse(orgId)
  if (!parsedOrgId.success) {
    throw new Error('Stripe subscription has missing or invalid organization metadata')
  }

  if (subscription.items.data.length !== 1) {
    throw new Error('Stripe subscription must contain exactly one plan item')
  }

  const priceId = subscription.items.data[0]?.price.id
  const plan = priceId ? PRICE_TO_PLAN.get(priceId) : undefined
  const status = STATUS_TO_DATABASE[subscription.status]

  if (!plan) {
    throw new Error('Stripe subscription has an unrecognized price ID')
  }
  if (!status) {
    throw new Error('Stripe subscription has an unsupported status: ' + subscription.status)
  }

  const customerId =
    typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id

  // Do not let a Stripe subscription or customer silently move between tenants.
  const { data: existing, error: existingError } = await supabase
    .from('subscriptions')
    .select('org_id, stripe_customer_id')
    .eq('stripe_subscription_id', subscription.id)
    .maybeSingle()

  if (existingError) throw existingError
  if (existing && existing.org_id !== parsedOrgId.data) {
    throw new Error('Stripe subscription is already associated with another organization')
  }
  if (existing?.stripe_customer_id && existing.stripe_customer_id !== customerId) {
    throw new Error('Stripe subscription customer does not match the stored customer')
  }

  const { data: customerSubscriptions, error: customerError } = await supabase
    .from('subscriptions')
    .select('org_id')
    .eq('stripe_customer_id', customerId)
    .neq('stripe_subscription_id', subscription.id)

  if (customerError) throw customerError
  if (customerSubscriptions?.some((row) => row.org_id !== parsedOrgId.data)) {
    throw new Error('Stripe customer is already associated with another organization')
  }

  const { error } = await supabase
    .from('subscriptions')
    .upsert({
      stripe_subscription_id: subscription.id,
      stripe_customer_id: customerId,
      org_id: parsedOrgId.data,
      plan,
      status,
      current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
      current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
      cancel_at_period_end: subscription.cancel_at_period_end,
    }, { onConflict: 'stripe_subscription_id' })

  if (error) throw error

  await syncOrganizationPlan(supabase, parsedOrgId.data)
}

async function syncOrganizationPlan(
  supabase: ReturnType<typeof createAdminClient>,
  orgId: string
) {
  const { data: subscriptions, error: subscriptionsError } = await supabase
    .from('subscriptions')
    .select('plan, status, current_period_end')
    .eq('org_id', orgId)

  if (subscriptionsError) throw subscriptionsError

  const now = Date.now()
  const currentSubscription = (subscriptions ?? [])
    .filter((item) =>
      ['active', 'trialing'].includes(item.status) &&
      (!item.current_period_end || new Date(item.current_period_end).getTime() > now)
    )
    .sort((a, b) =>
      new Date(b.current_period_end ?? 0).getTime() -
      new Date(a.current_period_end ?? 0).getTime()
    )[0]

  const plan = currentSubscription?.plan ?? 'free'
  const { error: organizationError } = await supabase
    .from('organizations')
    .update({ plan })
    .eq('id', orgId)

  if (organizationError) throw organizationError
}
