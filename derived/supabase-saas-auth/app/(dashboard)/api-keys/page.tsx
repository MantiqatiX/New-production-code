'use client'

import { useCallback, useEffect, useState } from 'react'
import { useOrg } from '@/hooks/use-org'
import { useUser } from '@/hooks/use-user'
import { formatDate } from '@/lib/utils'
import { Key, Plus, Trash2, Copy, Check, AlertTriangle } from 'lucide-react'

type ApiKeyScope = 'identity:read' | 'team:read' | 'billing:read' | 'api_keys:manage'

const API_KEY_SCOPES: Array<{ value: ApiKeyScope; label: string; description: string }> = [
  { value: 'identity:read', label: 'Identity read', description: 'Read the authenticated key and organization identity.' },
  { value: 'team:read', label: 'Team read', description: 'Read team and membership resources when those API endpoints are enabled.' },
  { value: 'billing:read', label: 'Billing read', description: 'Read billing and subscription resources when those API endpoints are enabled.' },
  { value: 'api_keys:manage', label: 'API key management', description: 'Manage API-key resources when those API endpoints are enabled.' },
]

interface ApiKey {
  id: string
  user_id: string
  name: string
  key_prefix: string
  scopes: ApiKeyScope[]
  last_used_at: string | null
  expires_at: string | null
  created_at: string
}

export default function ApiKeysPage() {
  const { membership, isAdmin, loading: orgLoading } = useOrg()
  const { user } = useUser()
  const orgId = membership?.org_id
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newKeyName, setNewKeyName] = useState('')
  const [selectedScopes, setSelectedScopes] = useState<ApiKeyScope[]>(['identity:read'])
  const [showForm, setShowForm] = useState(false)
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [revoking, setRevoking] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fetchKeys = useCallback(async () => {
    await Promise.resolve()
    if (!orgId) {
      setKeys([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/api-keys?org_id=${orgId}`)
      const data = await res.json().catch(() => null) as { keys?: ApiKey[]; error?: string } | null
      if (!res.ok) {
        setError(data?.error ?? 'Unable to load API keys.')
        return
      }
      setKeys(data?.keys ?? [])
    } catch (requestError) {
      console.error('API key list request failed:', requestError)
      setError('Could not contact the server while loading API keys.')
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    const initialFetch = window.setTimeout(() => { void fetchKeys() }, 0)
    return () => window.clearTimeout(initialFetch)
  }, [fetchKeys])

  async function createKey() {
    if (!newKeyName.trim() || !membership?.org_id) return
    setCreating(true)
    setError(null)
    try {
      const res = await fetch('/api/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newKeyName.trim(),
          org_id: membership.org_id,
          scopes: selectedScopes,
        }),
      })
      const data = await res.json().catch(() => null) as { key?: string; error?: string } | null
      if (!res.ok || typeof data?.key !== 'string') {
        setError(data?.error ?? 'Unable to create the API key.')
        return
      }
      setRevealedKey(data.key)
      setNewKeyName('')
      setSelectedScopes(['identity:read'])
      setShowForm(false)
      await fetchKeys()
    } catch (requestError) {
      console.error('API key creation request failed:', requestError)
      setError('Could not contact the server while creating the API key.')
    } finally {
      setCreating(false)
    }
  }

  async function revokeKey(id: string) {
    setRevoking(id)
    setError(null)
    try {
      const res = await fetch('/api/api-keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = await res.json().catch(() => null) as { error?: string } | null
      if (!res.ok) {
        setError(data?.error ?? 'Unable to revoke the API key.')
        return
      }
      setKeys((prev) => prev.filter((k) => k.id !== id))
    } catch (requestError) {
      console.error('API key revocation request failed:', requestError)
      setError('Could not contact the server while revoking the API key.')
    } finally {
      setRevoking(null)
    }
  }

  async function copyKey() {
    if (!revealedKey) return
    try {
      await navigator.clipboard.writeText(revealedKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (copyError) {
      console.error('API key copy failed:', copyError)
      setError('Clipboard access failed. Select and copy the key manually.')
    }
  }

  if (orgLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <div className="animate-spin h-6 w-6 border-2 border-blue-600 border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">API Keys</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage API keys for programmatic access to your organization.
          </p>
        </div>
        {isAdmin && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            New key
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Revealed key banner — shown ONCE after creation */}
      {revealedKey && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-xl p-4">
          <div className="flex items-start gap-3 mb-3">
            <AlertTriangle className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-green-800">Save your key now</p>
              <p className="text-xs text-green-700 mt-0.5">
                This is the only time you&apos;ll see the full key. It cannot be recovered.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-white border border-green-200 rounded-lg px-3 py-2">
            <code className="flex-1 text-xs text-gray-800 break-all font-mono">{revealedKey}</code>
            <button
              onClick={copyKey}
              className="shrink-0 p-1.5 rounded hover:bg-gray-100 transition-colors"
              title="Copy key"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-600" />
              ) : (
                <Copy className="h-4 w-4 text-gray-500" />
              )}
            </button>
          </div>
          <button
            onClick={() => setRevealedKey(null)}
            className="mt-3 text-xs text-green-700 hover:text-green-900 underline"
          >
            I&apos;ve saved it, dismiss
          </button>
        </div>
      )}

      {/* Create key form */}
      {showForm && (
        <div className="mb-6 bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">New API key</h3>
          <div className="flex gap-3">
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createKey()}
              placeholder="e.g. CI pipeline, Local dev"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            <button
              onClick={createKey}
              disabled={creating || !newKeyName.trim() || selectedScopes.length === 0}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
          </div>
          <p className="mt-2 text-xs text-gray-400">
            Give your key a descriptive name so you know where it&apos;s used.
          </p>
          <fieldset className="mt-4">
            <legend className="text-xs font-semibold text-gray-700 mb-2">Permissions for this key</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {API_KEY_SCOPES.map((scope) => (
                <label key={scope.value} className="flex items-start gap-2 rounded-lg border border-gray-200 p-3">
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(scope.value)}
                    onChange={(event) => setSelectedScopes((current) =>
                      event.target.checked
                        ? [...current, scope.value]
                        : current.filter((value) => value !== scope.value)
                    )}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-xs font-medium text-gray-800">{scope.label}</span>
                    <span className="block text-xs text-gray-500 mt-0.5">{scope.description}</span>
                  </span>
                </label>
              ))}
            </div>
            {selectedScopes.length === 0 && (
              <p role="alert" className="mt-2 text-xs text-red-600">Select at least one permission.</p>
            )}
          </fieldset>
        </div>
      )}

      {/* Keys list */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <div className="animate-spin h-5 w-5 border-2 border-blue-600 border-t-transparent rounded-full" />
          </div>
        ) : keys.length === 0 ? (
          <div className="py-12 text-center">
            <Key className="h-8 w-8 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-500">No API keys yet</p>
            <p className="text-xs text-gray-400 mt-1">
              {isAdmin ? 'Create a key to get started.' : 'Ask an admin to create an API key.'}
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Name</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Key</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Permissions</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Last used</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Created</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {keys.map((key) => (
                <tr key={key.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-gray-900">{key.name}</p>
                    {key.expires_at && (
                      <p className="text-xs text-gray-400 mt-0.5">
                        Expires {formatDate(key.expires_at)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <code className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-mono">
                      {key.key_prefix}
                    </code>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(key.scopes ?? []).map((scope) => (
                        <code key={scope} className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                          {scope}
                        </code>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {key.last_used_at ? formatDate(key.last_used_at) : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {formatDate(key.created_at)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {(membership?.role === 'owner' || key.user_id === user?.id) && (
                      <button
                        onClick={() => revokeKey(key.id)}
                        disabled={revoking === key.id}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                        title="Revoke key"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Security note */}
      <div className="mt-4 flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0 mt-0.5" />
        <p className="text-xs text-gray-500">
          API keys are limited by their selected permissions. Never commit them to source control or share them publicly. Revoke immediately if compromised.
        </p>
      </div>
    </div>
  )
}
