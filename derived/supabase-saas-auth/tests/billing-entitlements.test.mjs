import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isSubscriptionEntitled,
  selectEntitledSubscription,
} from '../lib/billing/entitlements.ts'

const NOW = Date.parse('2026-12-03T12:00:00.000Z')
const future = '2026-12-10T12:00:00.000Z'
const past = '2026-11-30T12:00:00.000Z'

test('active and trialing subscriptions remain entitled through a future period end', () => {
  assert.equal(isSubscriptionEntitled({ plan: 'pro', status: 'active', current_period_end: future }, NOW), true)
  assert.equal(isSubscriptionEntitled({ plan: 'starter', status: 'trialing', current_period_end: future }, NOW), true)
})

test('past_due retains access only until the recorded paid period ends', () => {
  assert.equal(isSubscriptionEntitled({ plan: 'pro', status: 'past_due', current_period_end: future }, NOW), true)
  assert.equal(isSubscriptionEntitled({ plan: 'pro', status: 'past_due', current_period_end: past }, NOW), false)
  assert.equal(isSubscriptionEntitled({ plan: 'pro', status: 'past_due', current_period_end: null }, NOW), false)
})

test('expired and non-entitled statuses do not grant access', () => {
  for (const status of ['active', 'trialing', 'past_due', 'incomplete', 'canceled', 'unpaid', 'unknown']) {
    assert.equal(
      isSubscriptionEntitled({ plan: 'pro', status, current_period_end: past }, NOW),
      false,
      status
    )
  }
})

test('active/trialing without a period end preserve legacy behavior; past_due does not', () => {
  assert.equal(isSubscriptionEntitled({ plan: 'starter', status: 'active', current_period_end: null }, NOW), true)
  assert.equal(isSubscriptionEntitled({ plan: 'starter', status: 'past_due', current_period_end: null }, NOW), false)
})

test('selection ignores expired subscriptions and picks the latest entitled period', () => {
  const selected = selectEntitledSubscription([
    { plan: 'starter', status: 'past_due', current_period_end: future },
    { plan: 'pro', status: 'active', current_period_end: '2026-12-05T12:00:00.000Z' },
    { plan: 'enterprise', status: 'active', current_period_end: past },
  ], NOW)

  assert.equal(selected?.plan, 'starter')
})
