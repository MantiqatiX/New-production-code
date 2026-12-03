'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { User } from '@supabase/supabase-js'

interface UserState {
  user: User | null
  loading: boolean
}

// Hook for client components that need the current user
export function useUser(): UserState {
  const [state, setState] = useState<UserState>({ user: null, loading: true })
  const supabase = createClient()

  useEffect(() => {
    let active = true
    let authEventObserved = false

    // Subscribe before the initial lookup so a login/logout event cannot be
    // overwritten by a slower getUser() response.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      authEventObserved = true
      if (active) {
        setState({ user: session?.user ?? null, loading: false })
      }
    })

    void supabase.auth.getUser()
      .then(({ data: { user }, error }) => {
        if (!active || authEventObserved) return

        if (error) {
          console.error('Unable to load the current user:', error.message)
        }

        setState({ user: error ? null : user, loading: false })
      })
      .catch((error: unknown) => {
        if (!active || authEventObserved) return

        console.error('Unable to load the current user:', error)
        setState({ user: null, loading: false })
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [supabase])

  return state
}
