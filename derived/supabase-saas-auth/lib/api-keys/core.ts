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
