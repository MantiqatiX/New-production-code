import assert from 'node:assert/strict'
import test from 'node:test'
import { hashApiKey, parseApiKeyAuthorization } from '../lib/api-keys/core.ts'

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
