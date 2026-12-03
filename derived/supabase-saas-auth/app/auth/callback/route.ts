import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const requestedNext = requestUrl.searchParams.get('next') ?? '/dashboard'

  // Only allow same-origin return paths. This blocks protocol-relative URLs,
  // backslash-based URL normalization and external redirect targets.
  const isAuthRoute = ['/login', '/signup', '/auth/callback'].some((route) =>
    requestedNext === route ||
    requestedNext.startsWith(route + '/') ||
    requestedNext.startsWith(route + '?')
  )
  const candidate = requestedNext.startsWith('/') &&
    !requestedNext.startsWith('//') &&
    !requestedNext.includes('\\') &&
    !isAuthRoute
    ? new URL(requestedNext, requestUrl.origin)
    : new URL('/dashboard', requestUrl.origin)
  const safeTarget = candidate.origin === requestUrl.origin
    ? candidate
    : new URL('/dashboard', requestUrl.origin)

  if (code) {
    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          },
        },
      }
    )

    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser()

      if (user && safeTarget.pathname !== '/onboarding' && safeTarget.pathname !== '/reset-password' && !safeTarget.pathname.startsWith('/invite/')) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('onboarding_completed')
          .eq('id', user.id)
          .maybeSingle()

        if (!profile?.onboarding_completed) {
          const { data: membership } = await supabase
            .from('organization_members')
            .select('org_id')
            .eq('user_id', user.id)
            .limit(1)
            .maybeSingle()

          if (!membership) {
            return NextResponse.redirect(new URL('/onboarding', requestUrl.origin))
          }
        }
      }

      return NextResponse.redirect(safeTarget)
    }
  }

  return NextResponse.redirect(new URL('/login?error=auth_failed', requestUrl.origin))
}
