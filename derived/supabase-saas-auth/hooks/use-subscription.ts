'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { isSubscriptionActive } from '@/lib/utils'

interface Subscription {
  plan: string
  status: string
  current_period_end: string | null
  cancel_at_period_end: boolean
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

    if (!orgId) {
      setState({ subscription: null, isPro: false, isEnterprise: false, loading: false })
      return () => {
        cancelled = true
      }
    }

    const supabase = createClient()

    async function loadSubscription() {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('plan, status, current_period_end, cancel_at_period_end')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (cancelled) return

      if (error) {
        console.error('Subscription lookup failed:', error)
        setState({ subscription: null, isPro: false, isEnterprise: false, loading: false })
        return
      }

      const active = isSubscriptionActive(data)
      setState({
        subscription: data,
        isPro: active && ['pro', 'enterprise'].includes(data?.plan ?? ''),
        isEnterprise: active && data?.plan === 'enterprise',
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
