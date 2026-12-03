'use client'

import { useState } from 'react'

interface BillingClientProps {
  orgId: string
  mode: 'checkout' | 'portal'
  priceId?: string
  label: string
  disabled?: boolean
  className?: string
}

export function BillingClient({ orgId, mode, priceId, label, disabled, className }: BillingClientProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    if (disabled || loading) return

    setLoading(true)
    setError(null)

    try {
      const endpoint = mode === 'checkout' ? '/api/billing/create-checkout' : '/api/billing/create-portal'
      const body = mode === 'checkout' ? { priceId, orgId } : { orgId }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const payload = await response.json().catch(() => null) as
        | { url?: unknown; error?: string }
        | null

      if (!response.ok) {
        setError(payload?.error ?? 'Unable to start the billing process.')
        return
      }

      if (typeof payload?.url !== 'string') {
        setError('The billing service returned an invalid destination.')
        return
      }

      const destination = new URL(payload.url)
      if (
        destination.protocol !== 'https:' ||
        !['checkout.stripe.com', 'billing.stripe.com'].includes(destination.hostname)
      ) {
        setError('The billing service returned an unsafe destination.')
        return
      }

      window.location.assign(destination.toString())
    } catch (requestError) {
      console.error('Billing request failed:', requestError)
      setError('Could not contact the billing service. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <button onClick={handleClick} disabled={disabled || loading} className={className}>
        {loading ? 'Loading...' : label}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  )
}
