import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const MarkReadSchema = z.object({
  ids: z.array(z.string().uuid()).max(100).optional(),
  all: z.boolean().optional(),
}).refine((value) => value.all === true || Boolean(value.ids?.length), {
  message: 'Provide ids[] or all: true',
})

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const searchParams = new URL(request.url).searchParams
  const rawLimit = Number.parseInt(searchParams.get('limit') ?? '20', 10)
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 20

  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, title, message, read, data, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('Notification query failed:', error)
    return NextResponse.json({ error: 'Unable to load notifications' }, { status: 500 })
  }

  const unreadCount = data?.filter((notification) => !notification.read).length ?? 0
  return NextResponse.json({ notifications: data ?? [], unreadCount })
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = MarkReadSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  let query = supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', user.id)

  if (parsed.data.all) {
    query = query.eq('read', false)
  } else {
    query = query.in('id', parsed.data.ids ?? [])
  }

  const { error } = await query
  if (error) {
    console.error('Notification update failed:', error)
    return NextResponse.json({ error: 'Unable to update notifications' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
