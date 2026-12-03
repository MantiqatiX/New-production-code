# Changelog

All notable changes to the Next.js + Supabase SaaS Starter Kit are documented here.

Format: [version] — date — description

---

## [Unreleased] — 2026-12-03

### P0 least-privilege API key scopes
- Added migration 029 with four allowed immutable scopes: `identity:read`, `team:read`, `billing:read`, and `api_keys:manage`. Existing keys retain only `identity:read`.
- API key creation validates and stores the requested scope set; the dashboard lets owners/admins choose scopes and lists them alongside key metadata.
- Added fail-closed scope validation; `GET /api/v1/whoami` requires `identity:read`. Future API endpoints must check their own exact scope and resource authorization.
- Added SQL checks for scope privileges/immutability, functional key creation checks, and unit tests for scope allow/deny. CI validation is pending.

### P0 distributed API-key rate limiting
- Added migration 028 with a server-only PostgreSQL fixed-window counter per API key.
- Added an atomic RPC so concurrent requests across application instances share the same bucket; current default is 120 requests per minute per key.
- The API-key authentication helper fails closed if the limiter is unavailable, returns HTTP 429 with `Retry-After` when exhausted, and exposes safe rate-limit headers on the reference endpoint.
- Added SQL assertions for counter privileges and window reset, unit tests for response parsing, and a two-session concurrency harness. CI validation is pending.

### P0 checkout concurrency protection
- Added migration 027 with a service-role-only, RLS-protected Checkout attempt ledger.
- Checkout attempts are serialized by organization row locks; concurrent requests cannot create parallel active sessions for the same organization.
- The original Stripe customer and success/cancel URLs are persisted with the attempt, so retries replay identical Stripe request parameters.
- A three-minute processing lease can be reclaimed after a crashed or timed-out request while preserving the original Stripe idempotency key.
- Completed Checkout URLs are reused until the Stripe Session expires; a different plan cannot replace an active attempt, and an expired Session permits a new attempt.
- Updated the Checkout route to retain the existing owner/admin authorization, active-subscription Billing Portal guard, and Stripe customer reuse behavior.
- Added parser tests for untrusted claim payloads, URL validation, and lease metadata.
- Added SQL functional checks for concurrent claims, stale-lease fencing, same-key recovery, ready-session reuse, plan conflicts, and session expiry.
- Added a two-session CI harness for concurrent checkout attempts. The new CI run must pass before treating this implementation as validated.


### CI verification
- CI run 354 passed all 26 migrations, SQL privilege/functional checks, lint, TypeScript, unit tests, production build, and clean package extraction/install checks.
- The package workflow runs `npm run test:unit`; the parent workflow verified the same test suite in the nested package and the clean extracted copy.

### Standalone package CI
- Added the API-key and proxy route-policy unit suite to the package's own `.github/workflows/ci.yml`, alongside its existing local Supabase SQL and concurrency checks.

### Proxy route boundary
- Narrowed the machine API proxy exception to the exact `GET /api/v1/whoami` path; nested paths and other methods remain session-protected.
- Added route-policy unit tests for public prefixes and the exact machine endpoint.

### CI verification
- CI run 352 passed all 26 migrations, API-key usage/privilege regression tests, application quality checks, and clean package extraction checks.
- CI run 353 passed route-policy tests for the exact API-key proxy exception, along with all migration, SQL, application quality, and clean extraction checks.

### API-key usage tracking and database guard
- Added migration 026 so only `service_role` may update `api_keys.last_used_at`; API key identity, tenant, hash, expiry, and creator remain immutable.
- Extended local SQL regression coverage to prove authenticated users cannot update usage metadata and the trusted server role can update it for a valid key.

### Machine API-key authentication
- Added server-only SHA-256 Bearer-key verification, expiry/revocation checks, and `last_used_at` updates.
- Added `GET /api/v1/whoami` as a reference API-key-protected endpoint and unit tests for credential parsing and hashing.
- Added an explicit proxy exception for the reference endpoint only; additional API routes must authenticate and authorize keys themselves.

### Framework baseline refresh
- Upgrade `@supabase/ssr` to 0.12.7 and `@supabase/supabase-js` to 2.120.0 to align with the generated PostgREST v12 database type definitions.
- Upgrade ESLint to the maintained 10.16.0 release; the previous ESLint 9 maintenance line is withdrawn.
- Move tenant RLS helper functions from the protected `auth` schema to the non-exposed `private` schema, with a forward migration that updates existing policies.
- Pin the Supabase CLI to 3.5.0, Zod to 4.6.7, and PostCSS to 8.5.23 to address dependency audit findings.
- Upgrade the Supabase CLI to 3.5.0 to remove the legacy CLI dependency tree.
- Upgrade to Next.js 16.5.0 and React/React DOM 19.3.1.
- Move the request/session entrypoint from the deprecated `middleware.ts` convention to Next.js 16 `proxy.ts`.
- Upgrade React Email to 6.11.18 and use its unified component exports.
- Move CI to the supported Node.js 24 LTS line and update Node/React type packages.

### Dependency security and tooling
- Pinned Next.js and eslint-config-next to 15.5.29, the patched Next.js 15 maintenance release available at this audit date.
- Replaced the deprecated `next lint` script with the ESLint CLI.

### Security and reliability hardening
- Added atomic organization onboarding, invite-acceptance onboarding completion, and server-side onboarding completion on organization membership.
- Hardened organization role changes and last-owner protection.
- Restricted authenticated reads of webhook signing secrets and invitation bearer tokens.
- Restricted authenticated writes to sensitive invitation, API-key, and profile columns.
- Restricted notification mutations to read acknowledgements; notification content remains system-generated.
- Moved invitation token retrieval to server-side email delivery only.
- Hardened Stripe signature verification, subscription-to-tenant association, organization plan synchronization, and failed-payment status refresh.
- Hardened API-key creation/revocation and one-time key responses.
- Added explicit middleware handling for signed webhooks, invitation pages, password recovery, and unauthenticated API requests.
- Corrected App Router links and preserved invitation return paths through login and OAuth.
- Added migration and staging acceptance guidance; production certification remains pending successful CI, database, and Stripe test-mode verification.

---

## [1.0.0] — 2026-05-20

### Initial release

**Auth**
- Email/password login and signup with email confirmation
- Google OAuth via Supabase Auth
- Forgot password + reset password flow
- Session management with `@supabase/ssr` (App Router compatible)
- Middleware with route protection and auth redirects

**Organizations**
- 3-step onboarding: create org → invite team → done
- Multi-tenant architecture with org isolation
- 4 roles: owner, admin, member, viewer
- RLS helper functions: `auth.user_org_ids()`, `auth.user_org_role()`

**Team management**
- Email invitations with 7-day expiry tokens
- Token-based invitation acceptance
- Pending invites list on team page
- Role assignment at invite time

**Billing**
- Stripe Checkout integration (single payment + subscription ready)
- Stripe Billing Portal for self-service management
- 4 webhook events: checkout completed, invoice paid, subscription updated, subscription deleted
- Subscription status synced to `subscriptions` table

**Emails**
- Welcome email (auto-sent on signup via Supabase Auth webhook)
- Team invitation email with expiry date
- Invoice/receipt email with itemized breakdown
- React Email templates, sent via Resend

**Dashboard**
- Stats overview with 4 metric cards
- Getting started checklist
- Dark sidebar with primary + secondary navigation
- Notifications bell (polling, mark-as-read, unread badge)
- Analytics page with PostHog/Mixpanel/Plausible setup guide

**Settings**
- Profile settings with Server Actions (full_name update)
- Password change with Server Actions
- Organization settings (name update, slug display)
- Danger zone (UI only — actions require confirmation)

**API**
- `POST /api/auth/trigger` — Supabase Auth webhook handler
- `POST /api/invitations` — create invitation
- `POST /api/invitations/accept` — accept via token
- `GET|PATCH /api/profile` — user profile
- `GET|PATCH /api/notifications` — list + mark read
- `GET|POST|DELETE /api/api-keys` — API key management
- `POST /api/billing/create-checkout` — Stripe checkout
- `POST /api/billing/create-portal` — Stripe portal
- `POST /api/webhooks/stripe` — Stripe events

**Database**
- `001_initial_schema.sql` — core tables + RLS + helper functions + profile trigger
- `002_onboarding.sql` — documentation
- `003_notifications_triggers.sql` — notification triggers + api_keys + webhooks tables

**UI Components**
- Badge (with StatusBadge and RoleBadge helpers)
- Button (5 variants + loading state)
- Input, Textarea, Select (accessible, with label/error/hint)
- Card, CardHeader, CardContent, CardFooter, StatCard
- Modal (keyboard trap, backdrop click, scroll lock)
- Toast + useToast() hook (success/error/warning/info)

**Hooks**
- `useUser()` — auth state with listener
- `useSubscription(orgId)` — subscription with isPro/isEnterprise flags
- `useOrg(orgId?)` — org membership with role helpers

**Config**
- `vercel.json` — all env vars mapped
- `.env.example` — all variables documented with comments
- `tsconfig.json` — strict mode + path aliases
- `tailwind.config.ts` — content paths including emails/
- `next.config.ts` — React Email external packages + image domains
- `package.json` — db:types, db:types:remote, email:preview scripts
