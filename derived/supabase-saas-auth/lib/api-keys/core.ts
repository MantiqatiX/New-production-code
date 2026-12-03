import { createHash } from 'node:crypto'

const API_KEY_PATTERN = /^sk_[a-f0-9]{64}$/

/**
 * Extract only a single, correctly formatted API key from an Authorization
 * Bearer header. Query-string and cookie credentials are intentionally ignored.
 */
export function parseApiKeyAuthorization(header: string | null): string | null {
  if (!header) return null

  const parts = header.trim().split(/\s+/)
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null
  }

  return API_KEY_PATTERN.test(parts[1]) ? parts[1] : null
}

/** Hash a generated API key before querying the server-only digest column. */
export function hashApiKey(apiKey: string): string {
  if (!API_KEY_PATTERN.test(apiKey)) {
    throw new TypeError('Invalid API key format')
  }

  return createHash('sha256').update(apiKey, 'utf8').digest('hex')
}

/** Reject revoked or expired credentials before authorizing an API request. */
export function isApiKeyRecordActive(
  record: { revoked_at: string | null; expires_at: string | null },
  now = Date.now()
): boolean {
  if (record.revoked_at !== null) return false
  if (record.expires_at === null) return true

  const expiry = new Date(record.expires_at).getTime()
  return Number.isFinite(expiry) && expiry > now
}


export interface ApiKeyRateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  retryAfterSeconds: number
}

/** Parse the server-only database rate-limit result and reject malformed RPC data. */
export function parseApiKeyRateLimitResult(value: unknown): ApiKeyRateLimitResult | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const record = value as Record<string, unknown>
  if (
    typeof record.allowed !== 'boolean' ||
    !Number.isInteger(record.limit) ||
    typeof record.limit !== 'number' ||
    record.limit < 1 ||
    !Number.isInteger(record.remaining) ||
    typeof record.remaining !== 'number' ||
    record.remaining < 0 ||
    record.remaining > record.limit ||
    !Number.isInteger(record.retry_after_seconds) ||
    typeof record.retry_after_seconds !== 'number' ||
    record.retry_after_seconds < 0 ||
    record.retry_after_seconds > 86400
  ) {
    return null
  }

  if (record.allowed && record.retry_after_seconds !== 0) return null
  if (!record.allowed && record.retry_after_seconds < 1) return null

  return {
    allowed: record.allowed,
    limit: record.limit,
    remaining: record.remaining,
    retryAfterSeconds: record.retry_after_seconds,
  }
}


export type ApiKeyScope =
  | 'identity:read'
  | 'team:read'
  | 'billing:read'
  | 'api_keys:manage'

const VALID_API_KEY_SCOPES: readonly ApiKeyScope[] = [
  'identity:read',
  'team:read',
  'billing:read',
  'api_keys:manage',
]

/** Fail closed when scope metadata is missing or contains unknown values. */
export function hasApiKeyScope(scopes: unknown, required: ApiKeyScope): boolean {
  if (!Array.isArray(scopes) || scopes.length === 0) return false
  if (!scopes.every((scope) =>
    typeof scope === 'string' && VALID_API_KEY_SCOPES.includes(scope as ApiKeyScope)
  )) return false
  return scopes.includes(required)
}
