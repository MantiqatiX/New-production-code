import { authenticateApiKey } from '@/lib/api-keys/server'
import { noStoreJson } from '@/lib/http'

/**
 * Reference machine-authenticated endpoint.
 * Other /api/v1 routes must call authenticateApiKey themselves.
 */
export async function GET(request: Request) {
  const authentication = await authenticateApiKey(request)
  if (!authentication.authenticated) return authentication.response

  const { principal } = authentication
  return noStoreJson({
    authenticated: true,
    organization: { id: principal.orgId },
    apiKey: {
      id: principal.id,
      name: principal.name,
      prefix: principal.prefix,
    },
    rateLimit: principal.rateLimit,
  }, {
    headers: {
      'X-RateLimit-Limit': String(principal.rateLimit.limit),
      'X-RateLimit-Remaining': String(principal.rateLimit.remaining),
    },
  })
}
