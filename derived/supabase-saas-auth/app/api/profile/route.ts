import { noStoreJson } from '@/lib/http'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const UpdateProfileSchema = z.object({
  full_name: z.string().trim().min(1, 'Name is required').max(100),
  avatar_url: z.string().url().optional().or(z.literal('')),
})

// PATCH /api/profile — update the authenticated user's profile
export async function PATCH(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return noStoreJson({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return noStoreJson({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = UpdateProfileSchema.safeParse(body)
  if (!parsed.success) {
    return noStoreJson(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 422 }
    )
  }

  const { full_name, avatar_url } = parsed.data

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name,
      ...(avatar_url !== undefined && { avatar_url: avatar_url || null }),
    })
    .eq('id', user.id)

  if (error) {
    console.error('Profile API update failed:', error)
    return noStoreJson({ error: 'Unable to update profile' }, { status: 500 })
  }

  return noStoreJson({ success: true })
}

// GET /api/profile — fetch the authenticated user's profile
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return noStoreJson({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url, created_at, updated_at')
    .eq('id', user.id)
    .single()

  if (error) {
    console.error('Profile API lookup failed:', error)
    return noStoreJson({ error: 'Unable to load profile' }, { status: 500 })
  }

  return noStoreJson({ profile: data })
}
