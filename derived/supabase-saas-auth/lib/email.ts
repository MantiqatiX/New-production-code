import { Resend } from 'resend'
import { WelcomeEmail } from '@/emails/welcome'
import { InviteEmail } from '@/emails/invite'

const FROM = process.env.EMAIL_FROM ?? 'hello@yourdomain.com'
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is required to send transactional email')
  }
  return new Resend(apiKey)
}

export async function sendWelcomeEmail(to: string, firstName: string) {
  return getResendClient().emails.send({
    from: FROM,
    to,
    subject: `Welcome to the app, ${firstName}!`,
    react: WelcomeEmail({ firstName, appUrl: APP_URL }),
  })
}

export async function sendInviteEmail({
  to,
  invitedByName,
  orgName,
  role,
  token,
}: {
  to: string
  invitedByName: string
  orgName: string
  role: string
  token: string
}) {
  const inviteUrl = new URL(`/invite/${encodeURIComponent(token)}`, APP_URL).toString()

  return getResendClient().emails.send({
    from: FROM,
    to,
    subject: `${invitedByName} invited you to join ${orgName}`,
    react: InviteEmail({ invitedByName, orgName, role, inviteUrl }),
  })
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  const safeResetUrl = new URL(resetUrl)
  const appOrigin = new URL(APP_URL).origin
  if (safeResetUrl.origin !== appOrigin) {
    throw new Error('Password reset URL must belong to the application origin')
  }

  return getResendClient().emails.send({
    from: FROM,
    to,
    subject: 'Reset your password',
    html: `
      <p>Click the link below to reset your password. This link expires in 1 hour.</p>
      <p><a href="${safeResetUrl.toString()}">Reset password</a></p>
      <p>If you didn't request this, ignore this email.</p>
    `,
  })
}
