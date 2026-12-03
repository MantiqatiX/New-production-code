import { authenticateApiKey } from '@/lib/api-keys/server'
import { hasApiKeyScope } from '@/lib/api-keys/core'
import { noStoreJson } from '@/lib/http'

/**
 * Reference machine-authenticated endpoint.
 * Other /api/v1 routes must call authenticateApiKey themselves.
 */
export async function GET(request: Request) {
  const authentication = await authenticateApiKey(request)
  if (!authentication.authenticated) return authentication.response

  const { principal } = authentication
  if (!hasApiKeyScope(principal.scopes, 'identity:read')) {
    return noStoreJson({ error: 'Insufficient API key scope', required_scope: 'identity:read' }, { status: 403 })
  }

  return noStoreJson({
    authenticated: true,
    organization: { id: principal.orgId },
    apiKey: {
      id: principal.id,
      name: principal.name,
      prefix: principal.prefix,
    },
    scopes: principal.scopes,
    rateLimit: principal.rateLimit,
  }, {
    headers: {
      'X-RateLimit-Limit': String(principal.rateLimit.limit),
      'X-RateLimit-Remaining': String(principal.rateLimit.remaining),
    },
  })
}
