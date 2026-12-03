import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const PatchSchema = z.object({
  ids: z.array(z.string().uuid()).max(100).optional(),
  all: z.boolean().optional(),
}).refine((value) => value.all === true || Boolean(value.ids?.length), {
  message: 'Provide ids[] or all: true',
})

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const requestedLimit = Number.parseInt(searchParams.get('limit') ?? '20', 10)
  const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, 50)
    : 20

  // The database contract uses body/read_at. The response keeps the
  // message/read shape expected by the existing notification component.
  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, title, body, data, read_at, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('Notification query failed:', error.message)
    return NextResponse.json({ error: 'Unable to load notifications' }, { status: 500 })
  }

  const notifications = (data ?? []).map((notification) => ({
    id: notification.id,
    type: notification.type,
    title: notification.title,
    message: notification.body,
    read: Boolean(notification.read_at),
    data: notification.data,
    created_at: notification.created_at,
  }))

  const unreadCount = notifications.filter((notification) => !notification.read).length
  return NextResponse.json({ notifications, unreadCount })
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide valid ids[] or all: true' }, { status: 400 })
  }

  let query = supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .is('read_at', null)

  if (parsed.data.all !== true) {
    query = query.in('id', parsed.data.ids ?? [])
  }

  const { error } = await query
  if (error) {
    console.error('Notification update failed:', error.message)
    return NextResponse.json({ error: 'Unable to update notifications' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
