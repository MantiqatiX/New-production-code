'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const INVITATION_ERROR_MESSAGES: Record<string, string> = {
  already_member: 'You are already a member of this organization. The invitation remains pending; ask an administrator to review your role.',
  invitation_email_mismatch: 'This invitation was sent to a different email address. Sign in with the invited email account.',
  invitation_already_used: 'This invitation has already been accepted.',
  invitation_expired: 'This invitation has expired. Ask an administrator to send a new invitation.',
  invalid_invitation: 'This invitation link is invalid or no longer available.',
  account_email_unavailable: 'Your account email could not be verified. Please sign in again.',
}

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
        const errorCode = data?.error
        setError(
          errorCode
            ? INVITATION_ERROR_MESSAGES[errorCode] ?? 'Failed to accept invitation. Please try again.'
            : 'Failed to accept invitation. Please try again.'
        )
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
