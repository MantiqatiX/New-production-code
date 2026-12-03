# Next.js + Supabase SaaS Starter Kit

> A Next.js + Supabase starter with authentication, organizations, roles, billing, transactional emails, and a dashboard. This is a reusable starting point, not a production-certified deployment. Configure and test it in an isolated environment before launch.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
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
| **API key management** | SHA-256 hashed, revocable, org-scoped, reveal-once on creation; server-side Bearer verification and a protected reference endpoint |
| **Audit log** | Append-only, 12 event types, admin-only view, SECURITY DEFINER insert |
| **Dashboard** | Sidebar, notifications, settings; analytics and revenue metrics are explicitly marked as not connected |
| **TypeScript** | Strict mode, full DB types, 3 hooks (useUser, useSubscription, useOrg) |

---

## Framework baseline

This starter targets Next.js 16.5.0, React 19.3.1, Node.js 24 LTS, and ESLint 10.16.0. The request/session entrypoint is `proxy.ts`, following the Next.js 16 convention. Email templates use React Email 6.11.18 through the unified `react-email` package rather than the deprecated standalone component package. Supabase CLI 3.5.0 manages local migrations and schema generation. The application uses `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.120.0.

## Tech stack

```
Next.js 16 (App Router)  →  Framework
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
npm ci
```

To create a completely independent repository, copy the contents of this folder into the root of your new repository before installing dependencies. Keep the included `LICENSE` and upstream attribution.
### 2. Set up environment

```bash
cp .env.example .env.local
# Fill in all values — see comments in .env.example
```

### 3. Run database migrations

The migration files use Supabase CLI timestamp names and are applied in lexical/time order. The package includes a minimal `supabase/config.toml`; it contains only a local project label, not a remote project reference or credentials.

From this package directory, start the local Supabase stack and rebuild its database from the committed migrations:

```bash
npm run db:start
npm run db:reset
```

`npm run db:start` starts the full local Supabase stack for application development. CI uses `npm run db:start:minimal`, which starts only PostgreSQL because the migration, schema-generation, and RLS regression jobs do not need Studio, Auth API, REST, Storage, or Realtime services.

`db reset` is destructive to the **local development database**: it recreates that local database and replays every migration. Do not add `--linked` to this command for a real or shared database.

The migration chain is:

1. `20261203000100_initial_schema.sql`
2. `20261203000200_onboarding.sql` — documentation only; creates no database objects.
3. `20261203000300_notifications_triggers.sql`
4. `20261203000400_audit_log.sql`
5. `20261203000500_accept_invitation.sql`
6. `20261203000600_notification_compatibility.sql`
7. `20261203000700_security_hardening.sql`
8. `20261203000800_member_profile_relationship.sql`
9. `20261203000900_atomic_organization_onboarding.sql`
10. `20261203001000_membership_role_guard.sql`
11. `20261203001100_organization_settings_admin_access.sql`
12. `20261203001200_invitation_and_webhook_access.sql`
13. `20261203001300_organization_plan_write_protection.sql`
14. `20261203001400_invite_acceptance_completes_onboarding.sql`
15. `20261203001500_invitation_token_server_only.sql`
16. `20261203001600_invitation_and_api_key_write_guards.sql`
17. `20261203001700_profile_write_guards.sql`
18. `20261203001800_notification_write_guards.sql`
19. `20261203001900_membership_completes_onboarding.sql`
20. `20261203002000_trigger_function_execute_guards.sql`
21. `20261203002100_api_key_hash_server_only.sql`
22. `20261203002200_invitation_existing_member_guard.sql`
23. `20261203002300_owner_removal_serialization.sql`
24. `20261203002400_private_tenant_rls_helpers.sql`
25. `20261203002500_stripe_webhook_event_idempotency.sql` — service-only event ledger with retry leases
26. `20261203002600_api_key_usage_tracking.sql` — allow service-only `last_used_at` updates while preserving key immutability
27. `20261203002700_checkout_attempt_idempotency.sql` — serialize per-organization Stripe Checkout attempts and preserve retry idempotency
28. `20261203002800_api_key_rate_limiting.sql` — enforce a shared fixed-window request limit per API key
29. `20261203002900_api_key_scopes.sql` — store and protect least-privilege API key scopes

Migration 012 adds its invitation role constraint as `NOT VALID` so existing rows remain available for review; validate it after checking legacy invitation data. Migration 015 removes browser access to `invitations.token`; the invitation API retrieves the token server-side only to deliver the email. Migrations 016–017 narrow writes to invitations, API keys, and profiles. Migration 018 makes notifications system-generated and permits users to update only the read acknowledgement. Migration 019 marks a profile onboarded when a trusted organization-membership insert occurs. Migration 020 revokes direct execution of trigger-only functions from browser-facing roles; existing triggers continue to work because PostgreSQL checks a trigger function's EXECUTE privilege when the trigger is created, not for each row operation. Migration 021 removes browser SELECT access to `api_keys.key_hash` while preserving access to safe metadata such as the name, prefix, expiry, and last-used fields. Migration 022 returns `already_member` without consuming a pending invitation when the accepting user is already a member of that organization; it also handles a concurrent duplicate membership insert. Migration 023 serializes owner demotion/removal through a write to the parent organization row, so concurrent owner removals cannot both pass against the same stale owner set; organization deletion cascades remain allowed. Migration 024 relocates tenant helper functions from the Supabase-managed `auth` schema to the internal `private` schema, updates all affected RLS policies including audit-log access, and grants only the schema usage/function execution needed by the roles evaluating those policies. Migration 025 adds a service-role-only Stripe event ledger. Migration 026 allows only `service_role` to update API-key `last_used_at`; the authenticated role can revoke keys but cannot forge usage metadata. Each webhook attempt gets a UUID lease token; only the current lease can mark the event complete or failed. Processed duplicates are acknowledged, active duplicates receive a retryable non-2xx response, failed events can be retried, and abandoned processing leases can be reclaimed after 15 minutes. Migration 027 adds a durable, service-only Checkout attempt ledger that serializes requests per organization, preserves the original Stripe idempotency key and request parameters across stale-lease retries, reuses a live session, and opens a new attempt only after session expiry. Migration 028 adds a Postgres-backed atomic fixed-window rate limiter shared across application instances; the current API-key default is 120 requests per 60 seconds. Migration 029 adds immutable API-key scopes; existing keys receive only `identity:read` and the `whoami` reference route requires that scope.

After `db reset`, the local regression suite consists of `security_privilege_checks.sql`, `functional_rls_checks.sql`, and `concurrent_owner_removal.sh`. The application unit suite also tests API-key Bearer parsing and hashing, rate-limit result parsing, least-privilege scope checks, and Checkout claim/URL validation. The repository CI workflow runs the database checks against a disposable local Supabase database and runs the unit suite, lint, typecheck, and production build. Run them locally before proposing migration/security changes; do not treat a successful static review as a substitute for execution.
### 4. Configure Supabase Auth

1. Dashboard → Authentication → Providers → enable Email + Google
2. Authentication → URL Configuration → add `http://localhost:3000/auth/callback` to Redirect URLs for local development, and add the exact production callback URL (for example, `https://yourdomain.com/auth/callback`) when deploying. OAuth and password-recovery links return through `/auth/callback` so the server can exchange the PKCE code before redirecting to the requested page.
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
├── emails/                      # welcome, invite, invoice (React Email 6)
├── hooks/                       # useUser, useSubscription, useOrg
├── lib/
│   ├── supabase/                # client + server + admin clients
│   ├── email.ts                 # sendWelcomeEmail, sendInviteEmail, ...
│   ├── utils.ts                 # cn, formatDate, relativeTime, ...
│   └── database.types.ts        # TypeScript types (regenerate with npm run db:types)
├── supabase/
│   ├── config.toml              # local CLI configuration (no remote credentials)
│   ├── migrations/              # timestamped schema, policy, and hardening migrations
│   └── checks/                  # SQL privilege regression checks
├── proxy.ts                     # session refresh + route protection (Next.js 16)
└── .env.example                 # all variables documented
```

---

### API-key protected reference endpoint

`GET /api/v1/whoami` accepts a generated key in the `Authorization: Bearer sk_...` header. The server hashes the raw credential and looks up only its SHA-256 digest through a server-only service-role client; the digest is never returned. Revoked and expired keys are rejected, and accepted use updates `last_used_at`. Credentials in query strings and cookies are not accepted. Keys carry immutable scopes selected at creation (`identity:read`, `team:read`, `billing:read`, `api_keys:manage`); the `whoami` endpoint requires `identity:read`. A database-backed shared fixed-window limiter allows 120 requests per minute per key by default and returns HTTP 429 with `Retry-After` when exceeded. The endpoint returns only the organization ID and safe key metadata.

For new endpoints, call `authenticateApiKey(request)` before doing any work, then require the exact scope with `hasApiKeyScope(principal.scopes, 'required:scope')` and enforce tenant/resource authorization. The helper authenticates a key and supplies its organization/user identity and scopes; it does not automatically authorize access to every resource. Only `identity:read` is currently consumed by a shipped reference endpoint; the other scope values define future capabilities and do not imply those endpoints exist.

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

The bundled quality workflow is at `.github/workflows/ci.yml` and runs after this folder is extracted as the root of its own repository. It installs from the lockfile, replays local migrations, regenerates database types, runs ESLint, TypeScript, unit tests, SQL privilege/functional/concurrency checks, and production build. While the starter remains nested in `New-production-code`, the parent repository uses `.github/workflows/derived-supabase-saas-auth.yml` to run the same checks from this package directory and additionally verify a clean extraction.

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

## Known integration boundaries

This is an application starter, not a finished multi-tenant SaaS product. The following pieces still require product-specific implementation:

- Analytics and revenue metrics are placeholders until an analytics and billing reporting source is connected.
- The billing UI currently exposes monthly Checkout options; annual price IDs are configured but an annual/monthly selector is not implemented. Checkout creation is serialized per organization in a server-only durable attempt ledger; retries reuse the same Stripe idempotency key and active Checkout URL.
- API keys can be created with explicit permissions, listed, revoked, and verified server-side with `authenticateApiKey()`. `GET /api/v1/whoami` is a protected reference endpoint. Only this exact GET path is exempted from proxy cookie-session authentication; nested paths and other HTTP methods are not exempt. Every additional `/api/v1` route must call the helper explicitly and enforce its required scope. A distributed Postgres-backed fixed-window limit of 120 requests per minute is enforced per key by the helper. Immutable per-key scope selection and the `identity:read` check on `whoami` are implemented; endpoint-specific authorization for future resources, IP/edge limits for session-authenticated sensitive endpoints, and abuse testing remain release gates.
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
6. It recalculates `organizations.plan` from entitled subscriptions. Active/trialing plans remain valid through their current period; `past_due` retains paid access only until the recorded `current_period_end`. A missing or expired period does not create an unlimited grace period. The plan column is not writable by authenticated tenant users
7. Existing active/trialing/past-due/incomplete subscriptions are managed through the Billing Portal rather than creating a second Checkout subscription
8. The internal `private.user_org_ids()` RLS helper gates tenant data access; keep the `private` schema out of Data API exposed schemas.
9. The webhook stores each Stripe event ID in `stripe_webhook_events`; browser roles cannot access the ledger or its RPCs.
10. Each processing attempt carries a unique lease token. A stale worker cannot complete or fail a newer attempt after a 15-minute lease is reclaimed.
11. Already-processed duplicates return success; deliveries that are still in progress receive HTTP 409 so Stripe can retry if the original worker stalls. Failed handlers return HTTP 500 after recording a retryable failure.
12. The local SQL suite tests event deduplication, event-type conflicts, retry attempts, stale-lease takeover, fencing of old workers, and a two-session concurrent claim. Real Stripe test-mode delivery and delayed/out-of-order events still require external verification. Migration 026 permits only `service_role` to update API-key `last_used_at`; all credential/tenant/identity fields remain immutable, and authenticated users still receive only the revoke column grant.
13. Migration 027 adds a server-only per-organization Checkout attempt ledger. Database row locking serializes concurrent requests; the original Stripe customer and return URLs are persisted with the attempt; a three-minute lease can be reclaimed after a crash while preserving the same Stripe idempotency key and exact request parameters; completed sessions are reused until their Stripe expiry; expired sessions allow a fresh attempt. The functional SQL suite and two-session harness verify claim/reclaim/lease fencing and duplicate-request behavior. A real Stripe test-mode checkout is still required before production certification.

---

## RLS design

The hardest part of multi-tenant SaaS on Supabase is avoiding infinite recursion in RLS policies. This kit uses a helper function pattern:

```sql
-- Instead of joining organization_members inside each policy (causes recursion),
-- a SECURITY DEFINER function caches the lookup:
CREATE OR REPLACE FUNCTION private.user_org_role(check_org_id UUID)
RETURNS TEXT
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = ''
AS $
  SELECT role
  FROM public.organization_members
  WHERE user_id = (SELECT auth.uid())
    AND org_id = check_org_id
$;
```

Every tenant policy calls a narrowly scoped helper in the internal, non-exposed `private` schema instead of recursively querying `organization_members`. The helpers use an empty `search_path` and schema-qualified object names. See migrations `20261203000100_initial_schema.sql` and `20261203002400_private_tenant_rls_helpers.sql` for the implementation.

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

## Internal database schema

The `private` schema contains internal RLS helper functions and must remain excluded from `[api].schemas` in `supabase/config.toml`. The committed configuration exposes only `public` and `graphql_public`. This setting applies to the local CLI stack only; before using a remote Supabase project, verify in Project Settings → API that `private` is also excluded from the remote Exposed schemas list. Do not add `private` to the PostgREST/Data API exposed schemas.

See `PRODUCTION_READINESS.md` for the hierarchical release gates and evidence still required before production certification.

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
