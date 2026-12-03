import assert from 'node:assert/strict'
import test from 'node:test'
import { hashApiKey, isApiKeyRecordActive, parseApiKeyAuthorization, parseApiKeyRateLimitResult, hasApiKeyScope } from '../lib/api-keys/core.ts'

const apiKey = `sk_${'a'.repeat(64)}`

test('parses a single valid Bearer API key', () => {
  assert.equal(parseApiKeyAuthorization(`Bearer ${apiKey}`), apiKey)
  assert.equal(parseApiKeyAuthorization(`bearer ${apiKey}`), apiKey)
})

test('rejects missing, malformed, or ambiguous Authorization credentials', () => {
  for (const header of [
    null,
    '',
    'Basic dXNlcjpwYXNz',
    'Bearer',
    'Bearer invalid',
    `Bearer ${apiKey} extra`,
    `Bearer ${apiKey.toUpperCase()}`,
  ]) {
    assert.equal(parseApiKeyAuthorization(header), null, String(header))
  }
})

test('hashes valid API keys to a fixed-size lowercase SHA-256 digest', () => {
  const digest = hashApiKey(apiKey)
  assert.match(digest, /^[a-f0-9]{64}$/)
  assert.notEqual(digest, apiKey)
  assert.equal(hashApiKey(apiKey), digest)
})

test('refuses to hash an invalid API key', () => {
  assert.throws(() => hashApiKey('sk_not-a-valid-key'), TypeError)
})

test('accepts active keys with no expiry or a future expiry', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z')
  assert.equal(isApiKeyRecordActive({ revoked_at: null, expires_at: null }, now), true)
  assert.equal(isApiKeyRecordActive({ revoked_at: null, expires_at: '2026-12-04T12:00:00.000Z' }, now), true)
})

test('rejects revoked, expired, and invalid-expiry keys', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z')
  assert.equal(isApiKeyRecordActive({ revoked_at: '2026-12-01T00:00:00.000Z', expires_at: null }, now), false)
  assert.equal(isApiKeyRecordActive({ revoked_at: null, expires_at: '2026-12-03T12:00:00.000Z' }, now), false)
  assert.equal(isApiKeyRecordActive({ revoked_at: null, expires_at: 'not-a-date' }, now), false)
})


test('parses an allowed distributed rate-limit result', () => {
  assert.deepEqual(
    parseApiKeyRateLimitResult({
      allowed: true,
      limit: 120,
      remaining: 119,
      reset_at: '2026-12-03T12:01:00.000Z',
      retry_after_seconds: 0,
    }),
    {
      allowed: true,
      limit: 120,
      remaining: 119,
      retryAfterSeconds: 0,
    }
  )
})

test('parses a blocked rate-limit result with a positive retry delay', () => {
  assert.deepEqual(
    parseApiKeyRateLimitResult({
      allowed: false,
      limit: 120,
      remaining: 0,
      retry_after_seconds: 17,
    }),
    {
      allowed: false,
      limit: 120,
      remaining: 0,
      retryAfterSeconds: 17,
    }
  )
})

test('rejects malformed or contradictory rate-limit results', () => {
  for (const value of [
    null,
    [],
    {},
    { allowed: true, limit: 120, remaining: 1, retry_after_seconds: 1 },
    { allowed: false, limit: 120, remaining: 0, retry_after_seconds: 0 },
    { allowed: true, limit: 120, remaining: 121, retry_after_seconds: 0 },
    { allowed: true, limit: 0, remaining: 0, retry_after_seconds: 0 },
    { allowed: false, limit: 120, remaining: -1, retry_after_seconds: 2 },
  ]) {
    assert.equal(parseApiKeyRateLimitResult(value), null)
  }
})


test('allows only explicitly granted API key scopes', () => {
  const scopes = ['identity:read', 'billing:read']
  assert.equal(hasApiKeyScope(scopes, 'identity:read'), true)
  assert.equal(hasApiKeyScope(scopes, 'billing:read'), true)
  assert.equal(hasApiKeyScope(scopes, 'team:read'), false)
  assert.equal(hasApiKeyScope(scopes, 'api_keys:manage'), false)
})

test('fails closed for missing, empty, or unknown API key scope metadata', () => {
  for (const scopes of [null, undefined, [], 'identity:read', ['identity:read', 'unknown:admin'], [1]]) {
    assert.equal(hasApiKeyScope(scopes, 'identity:read'), false)
  }
})
