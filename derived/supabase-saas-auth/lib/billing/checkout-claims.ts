export type CheckoutClaim =
  | {
      status: 'claimed'
      attemptId: string
      idempotencyKey: string
      leaseToken: string
      stripeCustomerId: string | null
      successUrl: string
      cancelUrl: string
    }
  | {
      status: 'ready'
      checkoutUrl: string
      sessionExpiresAt: string
    }
  | { status: 'in_progress' | 'conflict' }

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const IDEMPOTENCY_PATTERN = /^saas_checkout_[0-9a-f-]{36}$/i

export function isStripeCheckoutUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false

  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'checkout.stripe.com'
  } catch {
    return false
  }
}

export function isSafeCheckoutReturnUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false

  try {
    const url = new URL(value)
    const isLocalDevelopment =
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    return (url.protocol === 'https:' || isLocalDevelopment) &&
      !url.username &&
      !url.password
  } catch {
    return false
  }
}

export function parseCheckoutClaim(value: unknown): CheckoutClaim | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const record = value as Record<string, unknown>
  if (record.status === 'in_progress' || record.status === 'conflict') {
    return { status: record.status }
  }

  if (record.status === 'claimed') {
    if (
      typeof record.attempt_id !== 'string' ||
      !UUID_PATTERN.test(record.attempt_id) ||
      typeof record.lease_token !== 'string' ||
      !UUID_PATTERN.test(record.lease_token) ||
      typeof record.idempotency_key !== 'string' ||
      !IDEMPOTENCY_PATTERN.test(record.idempotency_key) ||
      !(record.stripe_customer_id === null ||
        (typeof record.stripe_customer_id === 'string' && /^cus_[a-zA-Z0-9]+$/.test(record.stripe_customer_id))) ||
      !isSafeCheckoutReturnUrl(record.success_url) ||
      !isSafeCheckoutReturnUrl(record.cancel_url)
    ) {
      return null
    }

    return {
      status: 'claimed',
      attemptId: record.attempt_id,
      idempotencyKey: record.idempotency_key,
      leaseToken: record.lease_token,
      stripeCustomerId: record.stripe_customer_id,
      successUrl: record.success_url,
      cancelUrl: record.cancel_url,
    }
  }

  if (record.status === 'ready') {
    if (
      !isStripeCheckoutUrl(record.checkout_url) ||
      typeof record.session_expires_at !== 'string' ||
      !Number.isFinite(Date.parse(record.session_expires_at)) ||
      Date.parse(record.session_expires_at) <= Date.now()
    ) {
      return null
    }

    return {
      status: 'ready',
      checkoutUrl: record.checkout_url,
      sessionExpiresAt: record.session_expires_at,
    }
  }

  return null
}
