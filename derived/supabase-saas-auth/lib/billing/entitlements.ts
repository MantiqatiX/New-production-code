export interface SubscriptionEntitlement {
  plan: string
  status: string
  current_period_end: string | null
}

/**
 * Active/trialing subscriptions retain access until their stored period ends.
 * A past_due subscription retains paid access only through that same period;
 * a missing or expired period never creates an indefinite grace period.
 */
export function isSubscriptionEntitled(
  subscription: SubscriptionEntitlement,
  now = Date.now()
): boolean {
  const end = subscription.current_period_end === null
    ? null
    : Date.parse(subscription.current_period_end)

  if (subscription.status === 'past_due') {
    return end !== null && Number.isFinite(end) && end > now
  }

  if (!['active', 'trialing'].includes(subscription.status)) {
    return false
  }

  return end === null || (Number.isFinite(end) && end > now)
}

export function selectEntitledSubscription(
  subscriptions: SubscriptionEntitlement[],
  now = Date.now()
): SubscriptionEntitlement | null {
  return subscriptions
    .filter((subscription) => isSubscriptionEntitled(subscription, now))
    .sort((left, right) => {
      const leftEnd = left.current_period_end === null
        ? Number.NEGATIVE_INFINITY
        : Date.parse(left.current_period_end)
      const rightEnd = right.current_period_end === null
        ? Number.NEGATIVE_INFINITY
        : Date.parse(right.current_period_end)
      return rightEnd - leftEnd
    })[0] ?? null
}
