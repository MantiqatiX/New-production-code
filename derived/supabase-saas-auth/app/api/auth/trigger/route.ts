import { timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sendWelcomeEmail } from '@/lib/email'

const AuthWebhookSchema = z.object({
  record: z.object({
    email: z.string().email(),
    raw_user_meta_data: z.record(z.unknown()).optional(),
  }),
})

function isValidWebhookSecret(provided: string | null, expected: string | undefined) {
  if (!provided || !expected) return false

  const providedBytes = Buffer.from(provided)
  const expectedBytes = Buffer.from(`Bearer ${expected}`)

  return providedBytes.length === expectedBytes.length
    && timingSafeEqual(providedBytes, expectedBytes)
}

export async function POST(request: Request) {
  const webhookSecret = process.env.SUPABASE_AUTH_WEBHOOK_SECRET
  if (!webhookSecret) {
    console.error('Supabase Auth webhook secret is not configured')
    return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 })
  }

  if (!isValidWebhookSecret(request.headers.get('Authorization'), webhookSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = AuthWebhookSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 })
  }

  const { email, raw_user_meta_data } = parsed.data.record
  const fullName = raw_user_meta_data?.full_name
  const firstName = typeof fullName === 'string'
    ? fullName.trim().split(/\\s+/)[0] || 'there'
    : 'there'

  try {
    await sendWelcomeEmail(email, firstName)
  } catch (error) {
    console.error('Welcome email delivery failed:', error)
    // Non-2xx response allows the webhook sender to retry according to its policy.
    return NextResponse.json({ error: 'Welcome email delivery failed' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}
