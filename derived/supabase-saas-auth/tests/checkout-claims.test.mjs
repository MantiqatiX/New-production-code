import assert from 'node:assert/strict'
import test from 'node:test'
import { isStripeCheckoutUrl, parseCheckoutClaim } from '../lib/billing/checkout-claims.ts'

const attemptId = '30000000-0000-4000-8000-000000000001'
const leaseToken = '30000000-0000-4000-8000-000000000002'
const idempotencyKey = 'saas_checkout_30000000-0000-4000-8000-000000000003'

test('accepts a valid claimed attempt and normalizes its fields', () => {
  assert.deepEqual(
    parseCheckoutClaim({
      status: 'claimed',
      attempt_id: attemptId,
      lease_token: leaseToken,
      idempotency_key: idempotencyKey,
    }),
    {
      status: 'claimed',
      attemptId,
      leaseToken,
      idempotencyKey,
    }
  )
})

test('accepts only known non-claimed statuses', () => {
  assert.deepEqual(parseCheckoutClaim({ status: 'in_progress' }), { status: 'in_progress' })
  assert.deepEqual(parseCheckoutClaim({ status: 'conflict' }), { status: 'conflict' })
  assert.equal(parseCheckoutClaim({ status: 'unknown' }), null)
})

test('rejects malformed lease IDs and unexpected idempotency keys', () => {
  assert.equal(parseCheckoutClaim({
    status: 'claimed',
    attempt_id: 'not-a-uuid',
    lease_token: leaseToken,
    idempotency_key: idempotencyKey,
  }), null)
  assert.equal(parseCheckoutClaim({
    status: 'claimed',
    attempt_id: attemptId,
    lease_token: leaseToken,
    idempotency_key: 'attacker-controlled-key',
  }), null)
})

test('accepts a ready session only with a live Stripe Checkout URL', () => {
  const future = new Date(Date.now() + 60_000).toISOString()
  assert.deepEqual(
    parseCheckoutClaim({
      status: 'ready',
      checkout_url: 'https://checkout.stripe.com/c/pay/cs_test_123',
      session_expires_at: future,
    }),
    {
      status: 'ready',
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_123',
      sessionExpiresAt: future,
    }
  )
})

test('rejects expired, malformed, or foreign checkout URLs', () => {
  assert.equal(isStripeCheckoutUrl('https://evil.example/checkout'), false)
  assert.equal(isStripeCheckoutUrl('http://checkout.stripe.com/c/pay/session'), false)
  assert.equal(isStripeCheckoutUrl('https://checkout.stripe.com.attacker.example/session'), false)
  assert.equal(parseCheckoutClaim({
    status: 'ready',
    checkout_url: 'https://checkout.stripe.com/c/pay/cs_test_123',
    session_expires_at: new Date(Date.now() - 60_000).toISOString(),
  }), null)
  assert.equal(parseCheckoutClaim({
    status: 'ready',
    checkout_url: 'https://evil.example/checkout',
    session_expires_at: new Date(Date.now() + 60_000).toISOString(),
  }), null)
})

test('fails closed for null, arrays, primitives, and incomplete claim payloads', () => {
  for (const value of [null, [], 'claimed', 42, {}, { status: 'claimed' }]) {
    assert.equal(parseCheckoutClaim(value), null)
  }
})
