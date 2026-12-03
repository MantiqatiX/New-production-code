import assert from 'node:assert/strict'
import test from 'node:test'
import { hashApiKey, isApiKeyRecordActive, parseApiKeyAuthorization } from '../lib/api-keys/core.ts'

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
