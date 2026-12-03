'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function AcceptInviteButton({ token }: { token: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAccept() {
    if (loading) return
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })

      const data = await res.json().catch(() => null) as { error?: string; success?: boolean } | null
      if (!res.ok || !data?.success) {
        setError(data?.error ?? 'Failed to accept invitation')
        return
      }

      router.push('/dashboard')
      router.refresh()
    } catch (requestError) {
      console.error('Invitation acceptance request failed:', requestError)
      setError('Could not contact the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      {error && (
        <p className="mb-3 text-sm text-red-600 text-center" role="alert">{error}</p>
      )}
      <button
        onClick={handleAccept}
        disabled={loading}
        className="w-full py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {loading ? 'Accepting...' : 'Accept invitation'}
      </button>
    </div>
  )
}
