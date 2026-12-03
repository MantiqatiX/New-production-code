'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { isSubscriptionActive } from '@/lib/utils'

interface Subscription {
  plan: string
  status: string
  current_period_end: string | null
  cancel_at_period_end: boolean | null
}

interface SubscriptionState {
  subscription: Subscription | null
  isPro: boolean
  isEnterprise: boolean
  loading: boolean
}

export function useSubscription(orgId: string | null): SubscriptionState {
  const [state, setState] = useState<SubscriptionState>({
    subscription: null,
    isPro: false,
    isEnterprise: false,
    loading: true,
  })

  useEffect(() => {
    let cancelled = false

    async function loadSubscription() {
      await Promise.resolve()
      if (cancelled) return

      if (!orgId) {
        setState({ subscription: null, isPro: false, isEnterprise: false, loading: false })
        return
      }

      const currentOrgId = orgId
    const supabase = createClient()
      const { data, error } = await supabase
        .from('subscriptions')
        .select('plan, status, current_period_end, cancel_at_period_end, created_at')
        .eq('org_id', currentOrgId)
        .order('created_at', { ascending: false })

      if (cancelled) return

      if (error) {
        console.error('Subscription lookup failed:', error)
        setState({ subscription: null, isPro: false, isEnterprise: false, loading: false })
        return
      }

      const subscription = data?.find((item) => isSubscriptionActive(item)) ?? data?.[0] ?? null
      const active = isSubscriptionActive(subscription)
      setState({
        subscription,
        isPro: active && ['pro', 'enterprise'].includes(subscription?.plan ?? ''),
        isEnterprise: active && subscription?.plan === 'enterprise',
        loading: false,
      })
    }

    void loadSubscription()

    return () => {
      cancelled = true
    }
  }, [orgId])

  return state
}
