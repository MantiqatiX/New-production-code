import { NextResponse } from 'next/server'

/**
 * Return JSON without allowing browser, proxy, or shared-cache storage.
 * Use for authenticated API responses and endpoints that return credentials,
 * tenant data, or short-lived billing/invitation URLs.
 */
export function noStoreJson(body: unknown, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'private, no-store, max-age=0')

  return NextResponse.json(body, { ...init, headers })
}
