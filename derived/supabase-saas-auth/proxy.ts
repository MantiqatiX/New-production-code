import { createServerClient, type CookieOptions } from '@supabase/ssr'
import type { Database } from '@/lib/database.types'
import { NextResponse, type NextRequest } from 'next/server'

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
  // This machine endpoint authenticates its own Authorization Bearer API key.
  '/api/v1/whoami',
  '/api/auth/trigger',
]

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — critical: do not remove this call
  const { data: { user } } = await supabase.auth.getUser()

  // Session refresh may set or clear cookies. Preserve those cookies on
  // redirects and JSON responses rather than returning a fresh response that
  // silently drops the Supabase session update.
  const withSessionCookies = (response: NextResponse) => {
    for (const cookie of supabaseResponse.cookies.getAll()) {
      response.cookies.set(cookie)
    }
    return response
  }

  const pathname = request.nextUrl.pathname
  const isPublicRoute = PUBLIC_ROUTES.some(route => pathname === route || pathname.startsWith(route + '/'))

  // Redirect unauthenticated users away from protected routes
  if (!user && !isPublicRoute) {
    if (pathname.startsWith('/api/')) {
      return withSessionCookies(NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ))
    }

    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('redirectTo', pathname)
    return withSessionCookies(NextResponse.redirect(url))
  }

  // Redirect authenticated users away from auth pages while preserving
  // a safe local return path such as an invitation acceptance URL.
  if (user && (pathname === '/login' || pathname === '/signup')) {
    const requested = request.nextUrl.searchParams.get('redirectTo')
    const isAuthRoute = requested
      ? ['/login', '/signup', '/auth/callback'].some((route) =>
          requested === route ||
          requested.startsWith(route + '/') ||
          requested.startsWith(route + '?')
        )
      : false
    const safePath = requested &&
      requested.startsWith('/') &&
      !requested.startsWith('//') &&
      !requested.includes('\\') &&
      !isAuthRoute
      ? new URL(requested, request.nextUrl.origin)
      : new URL('/dashboard', request.nextUrl.origin)

    const url = safePath.origin === request.nextUrl.origin
      ? safePath
      : new URL('/dashboard', request.nextUrl.origin)

    return withSessionCookies(NextResponse.redirect(url))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
