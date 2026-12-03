import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '../database.types'

type CookieOptions = {
  domain?: string
  expires?: Date
  httpOnly?: boolean
  maxAge?: number
  path?: string
  sameSite?: boolean | 'lax' | 'strict' | 'none'
  secure?: boolean
  priority?: 'low' | 'medium' | 'high'
  partitioned?: boolean
}

type CookieToSet = {
  name: string
  value: string
  options?: CookieOptions
}

// For Server Components and Route Handlers. The anon key keeps RLS active.
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: CookieToSet[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options)
            })
          } catch {
            // Server Components are read-only. Middleware refreshes the session.
          }
        },
      },
    }
  )
}

// For webhooks and trusted server-side tasks only. This bypasses RLS.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    throw new Error('Supabase admin client is not configured')
  }

  return createServerClient<Database>(
    url,
    serviceRoleKey,
    {
      cookies: { getAll: () => [], setAll: (_cookiesToSet: CookieToSet[]) => undefined },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )
}
