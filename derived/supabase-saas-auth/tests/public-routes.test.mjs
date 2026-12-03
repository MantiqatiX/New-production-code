import assert from 'node:assert/strict'
import test from 'node:test'
import { isPublicRoute } from '../lib/routing/public-routes.ts'

test('only GET on the exact API-key reference endpoint bypasses cookie auth', () => {
  assert.equal(isPublicRoute('/api/v1/whoami', 'GET'), true)
  assert.equal(isPublicRoute('/api/v1/whoami', 'HEAD'), false)
  assert.equal(isPublicRoute('/api/v1/whoami', 'POST'), false)
  assert.equal(isPublicRoute('/api/v1/whoami/nested', 'GET'), false)
  assert.equal(isPublicRoute('/api/v1/whoami/anything', 'POST'), false)
})

test('known browser and signed webhook prefixes remain public', () => {
  assert.equal(isPublicRoute('/', 'GET'), true)
  assert.equal(isPublicRoute('/login', 'GET'), true)
  assert.equal(isPublicRoute('/invite/example-token', 'GET'), true)
  assert.equal(isPublicRoute('/api/webhooks/stripe', 'POST'), true)
  assert.equal(isPublicRoute('/api/auth/trigger', 'POST'), true)
})

test('unlisted API and application routes remain protected', () => {
  assert.equal(isPublicRoute('/api/v1/users', 'GET'), false)
  assert.equal(isPublicRoute('/api/private', 'GET'), false)
  assert.equal(isPublicRoute('/dashboard', 'GET'), false)
})
