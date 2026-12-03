# Next.js + Supabase SaaS Starter Kit

> A Next.js + Supabase starter with authentication, organizations, roles, billing, transactional emails, and a dashboard. This is a reusable starting point, not a production-certified deployment. Configure and test it in an isolated environment before launch.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-ready-3ECF8E?logo=supabase)](https://supabase.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript)](https://www.typescriptlang.org)
[![Stripe](https://img.shields.io/badge/Stripe-billing-635BFF?logo=stripe)](https://stripe.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Repository](https://img.shields.io/badge/source-MantiqatiX%2FNew--production--code-181717?logo=github)](https://github.com/MantiqatiX/New-production-code)

---

## Why this exists

Every SaaS project starts the same way:

- Week 1: Auth (email, OAuth, forgot password, reset)
- Week 2: User profiles, organizations, roles
- Week 3: Stripe subscriptions + webhooks
- Week 4: Emails, dashboard, settings

That's **4 weeks before you write a single line of your actual product**. This kit skips all of it.

---

## What's included

| Feature | Details |
|---------|---------|
| **Auth** | Email/password + Google OAuth + forgot/reset. `@supabase/ssr` — uses `getUser()`, not `getSession()` |
| **Multi-tenant orgs** | Owner, admin, member, viewer — starter RLS policies are included; verify tenant isolation before production |
| **Team invitations** | Token-based, email delivery, role assignment, pending invites list |
| **Stripe billing** | Checkout, Billing Portal, and subscription webhook handlers; verify payment and webhook scenarios in Stripe test mode |
| **Transactional emails** | Welcome/invite delivery flows plus an invoice React Email template — Resend |
| **Notifications** | Notification API, unread badge, and mark-as-read flow |
| **API key management** | SHA-256 hashed, revocable, org-scoped, reveal-once on creation |
| **Audit log** | Append-only, 12 event types, admin-only view, SECURITY DEFINER insert |
| **Dashboard** | Sidebar, notifications, settings; analytics and revenue metrics are explicitly marked as not connected |
| **TypeScript** | Strict mode, full DB types, 3 hooks (useUser, useSubscription, useOrg) |

---

## Tech stack

```
Next.js 15 (App Router)  →  Framework
Supabase                 →  Database + Auth + RLS
Stripe                   →  Payments
Resend + React Email     →  Transactional emails
Tailwind CSS             →  Styling
TypeScript               →  Type safety
Vercel                   →  Deployment
```

---

## Quick start

### 1. Get the standalone starter

The source package lives at `derived/supabase-saas-auth/` in this repository. You can work directly from that folder or copy its contents into a new repository.

```bash
git clone https://github.com/MantiqatiX/New-production-code.git
cd New-production-code/derived/supabase-saas-auth
npm install
npm run db:start
```

To create a completely independent repository, copy the contents of this folder into the root of your new repository before installing dependencies. Keep the included `LICENSE` and upstream attribution.
### 2. Set up environment

```bash
cp .env.example .env.local
# Fill in all values — see comments in .env.example
```

### 3. Run database migrations

For local development and database tests, this package includes `supabase/config.toml` targeting an isolated PostgreSQL 17 stack. Start it with `npm run db:start`, open the local Studio at `http://127.0.0.1:54323`, and use its SQL Editor to apply the migration files below in order. Do not paste these migrations into a hosted project when you intend to run local tests.

The SQL files in this starter are a numbered sequence. For this copy, apply them in order through the Supabase SQL Editor unless you have converted the filenames to the timestamp format required by your Supabase CLI workflow.

Run these files in order:

1. `001_initial_schema.sql`
2. `003_notifications_triggers.sql`
3. `004_audit_log.sql`
4. `005_accept_invitation.sql`
5. `006_notification_compatibility.sql`
6. `007_security_hardening.sql`
7. `008_member_profile_relationship.sql`
8. `009_atomic_organization_onboarding.sql`
9. `010_membership_role_guard.sql`
10. `011_organization_settings_admin_access.sql`
11. `012_invitation_and_webhook_access.sql`
12. `013_organization_plan_write_protection.sql`
13. `014_invite_acceptance_completes_onboarding.sql`
14. `015_invitation_token_server_only.sql`
15. `016_invitation_and_api_key_write_guards.sql`
16. `017_profile_write_guards.sql`
17. `018_notification_write_guards.sql`
18. `019_membership_completes_onboarding.sql`
19. `020_trigger_function_execute_guards.sql`
20. `021_invitation_existing_member_guard.sql`
21. `022_owner_removal_serialization.sql`

`002_onboarding.sql` is documentation only and adds no database objects. Do not skip migrations 005–019: they complete invitation acceptance, notification compatibility, security hardening, team profile joins, atomic first-owner onboarding, organization-role safeguards, organization settings RLS, invitation role constraints, server-only webhook signing-secret access, billing-controlled organization plan protection, onboarding completion for invited users, and server-only reads of invitation bearer tokens, narrow invitation/API-key write privileges, protected profile onboarding fields, system-generated notification content, server-side onboarding completion when an organization membership is created, removal of direct EXECUTE privileges from trigger-only functions, and prevention of invitation consumption when the accepting user is already a member, and transaction-safe owner removal checks.

Migration 012 adds its invitation role constraint as `NOT VALID` so existing rows remain available for review; validate it after checking legacy invitation data. Migration 015 removes browser access to `invitations.token`; the invitation API retrieves the token server-side only to deliver the email. Migrations 016–017 narrow writes to invitations, API keys, and profiles. Migration 018 makes notifications system-generated and permits users to update only the read acknowledgement. Migration 019 marks a profile onboarded when a trusted organization-membership insert occurs. Migration 020 revokes direct execution of trigger-only functions from browser-facing roles; installed triggers continue to run normally. Migration 021 returns `already_member` without consuming a pending invitation when the user already belongs to the target organization, including a concurrent duplicate-membership attempt. Migration 022 serializes owner demotions/deletions through an organization-row write so concurrent transactions cannot both validate against an outdated owner set; cascading organization deletion is allowed.

After applying the migrations to the local stack, run `supabase/checks/security_privilege_checks.sql` in the local Studio SQL Editor. It raises an exception if browser roles regain access to invitation/webhook secrets or the organization plan column. Run `npm run db:test` to execute the pgTAP suite. The owner concurrency procedure remains a separate two-session manual test. Run `npm run db:stop` when finished. For a hosted project, explicitly link the intended project and review each command target before using any remote CLI command. It raises an exception if browser roles regain access to invitation/webhook secrets or the organization plan column. For disposable local integration tests, run `supabase test db`; the initial pgTAP suite is in `supabase/tests/rls_invitation_notifications.test.sql` and covers tenant isolation, notification acknowledgement synchronization, duplicate invitation acceptance, and trigger-function execution privileges. The two-session owner-removal concurrency procedure is documented in `supabase/checks/owner_concurrency_two_session_test.md` and must be run separately under READ COMMITTED and REPEATABLE READ.
### 4. Configure Supabase Auth

1. Dashboard → Authentication → Providers → enable Email + Google
2. Authentication → URL Configuration → add `http://localhost:3000/auth/callback`
3. Set `SUPABASE_AUTH_WEBHOOK_SECRET` in your app environment and configure the same random secret as the Authorization Bearer value for the Supabase `auth.users` INSERT webhook targeting `/api/auth/trigger`. Do not reuse the service-role key.

### 5. Start dev server

```bash
# Terminal 1
npm run dev

# Terminal 2 (Stripe webhooks)
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

---

## Project structure

```
├── app/
│   ├── (auth)/                  # login, signup, forgot-password, reset-password
│   ├── auth/callback/           # OAuth callback
│   ├── onboarding/              # 3-step org setup
│   ├── invite/[token]/          # accept team invitation
│   └── (dashboard)/             # protected shell
│       ├── layout.tsx           # auth check + sidebar + notifications
│       ├── dashboard/           # home
│       ├── team/                # members + invite
│       ├── billing/             # Stripe plans
│       ├── analytics/           # analytics setup
│       ├── api-keys/            # API key management UI
│       ├── audit-log/           # audit log (admins)
│       ├── settings/            # profile + password
│       └── org/                 # organization settings
├── app/api/
│   ├── auth/trigger/            # Supabase webhook → welcome email
│   ├── invitations/             # create + accept
│   ├── profile/                 # GET + PATCH
│   ├── notifications/           # list + mark-read
│   ├── api-keys/                # CRUD (hashed)
│   ├── billing/                 # checkout + portal
│   └── webhooks/stripe/         # Stripe events
├── components/
│   ├── dashboard/               # Sidebar, NotificationsBell
│   └── ui/                      # Button, Input, Card, Modal, Toast, Badge
├── emails/                      # welcome, invite, invoice (React Email)
├── hooks/                       # useUser, useSubscription, useOrg
├── lib/
│   ├── supabase/                # client + server + admin clients
│   ├── email.ts                 # sendWelcomeEmail, sendInviteEmail, ...
│   ├── utils.ts                 # cn, formatDate, relativeTime, ...
│   └── database.types.ts        # TypeScript types (regenerate with npm run db:types)
├── supabase/migrations/         # ordered schema, policy, and hardening migrations
├── middleware.ts                # session refresh + route protection
└── .env.example                 # all variables documented
```

---

### App Router URL map

The `(dashboard)` directory is a Next.js route group and does not become part of the URL:

| Page file | Public route |
|---|---|
| `app/(dashboard)/dashboard/page.tsx` | `/dashboard` |
| `app/(dashboard)/team/page.tsx` | `/team` |
| `app/(dashboard)/analytics/page.tsx` | `/analytics` |
| `app/(dashboard)/billing/page.tsx` | `/billing` |
| `app/(dashboard)/settings/page.tsx` | `/settings` |
| `app/(dashboard)/org/page.tsx` | `/org` |
| `app/(dashboard)/api-keys/page.tsx` | `/api-keys` |
| `app/(dashboard)/audit-log/page.tsx` | `/audit-log` |

The bundled quality workflow is at `.github/workflows/ci.yml` and runs after this folder is extracted as the root of its own repository. While the starter remains nested in `New-production-code`, the parent repository uses `.github/workflows/derived-supabase-saas-auth.yml` to run the same lint, typecheck, and production-build checks from this package directory.

---

## Auth patterns

### Server Component
```typescript
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function Page() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
}
```

### Server Action
```typescript
async function updateProfile(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // ...
  revalidatePath('/settings')
}
```

### Client hook
```typescript
'use client'
import { useUser } from '@/hooks/use-user'

export function Component() {
  const { user, loading } = useUser()
}
```

---

## Production readiness tracking

See [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) for the hierarchical audit tree and release gates, and [SUPPLY_CHAIN_AUDIT.md](SUPPLY_CHAIN_AUDIT.md) for the framework security update, Dependency Review limitation, and lockfile requirements.

---

## Known integration boundaries

This is an application starter, not a finished multi-tenant SaaS product. The following pieces still require product-specific implementation:

- Analytics and revenue metrics are placeholders until an analytics and billing reporting source is connected.
- The billing UI currently exposes monthly Checkout options; annual price IDs are configured but an annual/monthly selector is not implemented.
- API keys can be created, listed, and revoked, but an API authentication middleware and protected public API surface are not included.
- Webhook signing-secret storage is protected from browser reads, but an outbound event dispatcher, retry queue, and webhook-management UI are not included.
- Notification delivery and mark-as-read work; user-level notification preference persistence is not implemented.
- Team invitations and membership listing are included; member role-change and removal controls are not included in the UI.
- Ownership transfer, organization deletion, account deletion, and global session revocation are not implemented.
- Product-specific Terms of Service and Privacy Policy pages are not included; prepare and review them before accepting real users.
- The invoice email template is included, but automatic invoice-email delivery must be connected to the billing workflow.

Do not expose these as completed product features until the corresponding service, UI, and tests have been implemented.

---

## Stripe billing flow

1. User clicks "Upgrade" → `POST /api/billing/create-checkout`
2. Redirect to Stripe Checkout (`client_reference_id` = orgId)
3. Stripe fires `checkout.session.completed`
4. Webhook verifies the Stripe signature and retrieves the current subscription object for updates and failed/action-required invoice events
5. The webhook validates the organization UUID, configured price, customer ownership, and existing subscription-to-tenant association before persistence
6. It recalculates `organizations.plan` from current active/trialing subscriptions; the plan column is not writable by authenticated tenant users
7. Existing active/trialing/past-due/incomplete subscriptions are managed through the Billing Portal rather than creating a second Checkout subscription
8. RLS helper `auth.user_org_ids()` gates tenant data access

---

## RLS design

The hardest part of multi-tenant SaaS on Supabase is avoiding infinite recursion in RLS policies. This kit uses a helper function pattern:

```sql
-- Instead of joining organization_members inside each policy (causes recursion),
-- a SECURITY DEFINER function caches the lookup:
CREATE FUNCTION auth.user_org_role(org_id UUID)
RETURNS TEXT AS $$
  SELECT role FROM organization_members
  WHERE user_id = auth.uid() AND org_id = $1
$$ LANGUAGE sql STABLE SECURITY DEFINER;
```

Every table policy calls `auth.user_org_role()` instead of querying `organization_members` directly. See `supabase/migrations/001_initial_schema.sql` for the full implementation.

---

## Deploy to Vercel

Deploy this package after setting its folder as the Vercel Root Directory, or after copying the package contents into the root of an independent repository.

Or via CLI:
```bash
vercel
```

**Post-deploy checklist:**
- [ ] Add production URL to Supabase → Auth → Redirect URLs
- [ ] Add `https://yourdomain.com/api/webhooks/stripe` in Stripe → Webhooks
- [ ] Set all env vars in Vercel project settings
- [ ] Run migrations on production database

---

## Database types

After schema changes:
```bash
npm run db:types          # local Supabase
npm run db:types:remote   # remote project
```

---

## Customization

See [CUSTOMIZATION.md](CUSTOMIZATION.md) for the 12 most common modifications (add a new page, remove Stripe, swap Resend for another provider, etc.).

---

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for version history.

---

## Contributing

PRs welcome. Please open an issue first for major changes.

---

## License

MIT — use in personal and commercial projects. See [LICENSE](LICENSE).

---

## Source attribution

This starter is derived from the MIT-licensed [Edraid Next.js + Supabase SaaS Starter](https://github.com/Edraid/nextjs-supabase-saas-starter). The upstream MIT copyright and permission notice are preserved in the included `LICENSE` file. The security, onboarding, billing, route, and documentation changes in this derived copy are maintained separately.

## Support

If this saved you time:
- ⭐ Star this repo — it helps others find it
- 🐦 Follow [@Edraid1](https://twitter.com/Edraid1) for more Supabase + Next.js content
- 💬 Open an issue if something doesn't work
