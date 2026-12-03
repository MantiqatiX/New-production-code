const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/invite',
  '/pricing',
  '/api/webhooks',
  '/api/auth/trigger',
]

/**
 * Public browser routes use their intended route prefixes. The machine API
 * reference endpoint is a deliberate exception: only its exact GET route is
 * public to the proxy, and it performs its own Bearer-key authentication.
 */
export function isPublicRoute(pathname: string, method: string): boolean {
  if (pathname === '/api/v1/whoami') {
    return method.toUpperCase() === 'GET'
  }

  return PUBLIC_ROUTES.some((route) =>
    pathname === route || pathname.startsWith(route + '/')
  )
}
