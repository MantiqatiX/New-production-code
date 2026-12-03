# External Source Library — Technical Catalog

## Scope and integrity

This document catalogs the three independent public-source snapshots stored under `external-vendor/`.
It does not integrate them with one another or with MantiqatiX.

| Snapshot | Upstream repository | Pinned commit | Upstream files | Integrity result |
|---|---|---|---:|---|
| `mkdirs` | [MkThingsHQ/mkdirs](https://github.com/MkThingsHQ/mkdirs) | `5ba423d494f82135b4177252b238e0a1f148618c` | 422 | Exact path, mode, and blob-SHA match |
| `supabase-saas-auth` | [Edraid/nextjs-supabase-saas-starter](https://github.com/Edraid/nextjs-supabase-saas-starter) | `f92b8a894d237bc16d839f13b342e89b9a4a6dc7` | 67 | Exact path, mode, and blob-SHA match |
| `mercur` | [mercurjs/mercur](https://github.com/mercurjs/mercur) | `4d643f4c278fb1f0e9828168a41eb0aa4a5c3987` | 7,313 | Exact path, mode, and blob-SHA match |

All snapshots include a `.SOURCE-COMMIT` marker. The final independent audit compared every non-tree source entry against the committed `main` tree. Missing files: **0**. SHA/mode/type mismatches: **0**. Unexpected files inside the snapshots (excluding the provenance marker): **0**.

The snapshots are preserved as source material. They have not been dependency-installed, built, deployed, or runtime-tested as part of this catalog.

---

## 1. Mkdirs — directory/listing website starter

**Location:** `external-vendor/mkdirs/`
**Declared license:** Apache-2.0
**Primary purpose:** A configurable directory website with listings, categories, tags, search, user submissions, content management, and monetization.

### Architecture found

- Next.js 14.2.35, React 18, and TypeScript.
- Auth.js / NextAuth 5 beta with Google, GitHub, and credentials providers.
- Sanity is used as the content system and as the Auth.js adapter's user/account/verification-token store.
- Sanity Studio includes structure, visual presentation, media, markdown, dashboard, singleton, code-input, and Unsplash asset-source tools.
- Stripe is used for paid and sponsored submissions.
- Resend is used for transactional email and newsletter flows.
- AI SDK providers are included for Google, OpenAI, DeepSeek, xAI, and OpenRouter.
- A pnpm lockfile is present.
- The package manifest does not declare a test script, and no test/spec files were found by the repository-tree inventory. Treat test coverage as unverified and add targeted tests before production use.

### Useful entry points

- `src/auth.ts` — Auth.js initialization, Sanity adapter, JWT/session callbacks, role propagation, and credential-email-verification gate.
- `src/auth.config.ts` — GitHub, Google, and credentials providers.
- `src/middleware.ts` and `src/routes.ts` — public/auth route policy and redirects.
- `src/sanity/sanity-adapter.ts` — Sanity-backed Auth.js adapter.
- `sanity.config.ts` — Sanity Studio configuration.
- `.env.example` — required integrations and environment variable names.
- Public website routes cover the home page, search, categories, collections, tags, item detail, blog, and pricing.
- Protected routes cover dashboard, listing submission, editing, payment, publishing, and account settings. API routes include Auth.js, Stripe webhooks, image upload, email, preview/draft mode, and Open Graph images.
- The Sanity `item` document includes listing name/slug, featured flag, links, description/introduction, collections, categories, tags, submitter, images, publish date, plan selection, and separate free/pro/sponsor workflow statuses.

### Setup dependencies

A real deployment needs a Sanity project/dataset and API token, Auth.js secret and OAuth credentials as applicable, Stripe keys and webhook configuration for paid submissions, Resend credentials for email, an application URL, and any AI provider keys used by enabled features.

### Initial code-review notes

- `src/data/user.ts`, `src/data/account.ts`, and `src/data/order.ts` construct GROQ queries by interpolating values such as email, user IDs, provider account IDs, provider names, and order references into query strings. Replace these with parameterized GROQ queries before accepting untrusted values in production.
- **Stripe plan/price trust boundary:** `createCheckoutSession` accepts `priceId` and `pricePlan` from its caller. It checks listing ownership, but does not enforce a server-side mapping between the permitted Stripe Price ID and the plan name. The webhook later trusts `pricePlan` in session metadata when granting Pro/Sponsor state. Derive the plan from a server-side allow-list and verify the actual Stripe line item before granting paid features.
- **Payment state verification:** the `checkout.session.completed` handler sets `paid: true` without checking `session.payment_status`. Verify the payment state and explicitly handle asynchronous payment success/failure events before updating the listing.
- The webhook verifies Stripe signatures and checks for an existing order before creating another one. Still test duplicate/out-of-order events, concurrent delivery, missing metadata, and partial failures between Sanity writes, email, and Discord notification.
- The Auth.js storage adapter writes user and OAuth-account information into Sanity. Sanity permissions, token scope, private-field handling, and backup/access policies therefore need to be reviewed as part of deployment.
- The repository contains a broad set of integrations. Only the required providers should be configured and enabled for a given deployment.

These are review findings, not modifications to the upstream snapshot.

---

## 2. Supabase SaaS Auth — multi-tenant SaaS foundation

**Location:** `external-vendor/supabase-saas-auth/`
**Declared license:** MIT
**Primary purpose:** A Next.js App Router SaaS starter with Supabase Auth/Database/RLS, organizations and roles, invitations, Stripe billing, emails, notifications, API keys, and audit logging.

### Architecture found

- Next.js 15 and React 19.
- Supabase JS plus `@supabase/ssr`.
- Server-side Supabase client uses the anon key and relies on RLS.
- Separate admin client uses the service-role key and bypasses RLS; it must remain server-only.
- Stripe Checkout/Billing Portal and webhook handling.
- Resend and React Email.
- Middleware refreshes sessions with `supabase.auth.getUser()` and protects dashboard routes.
- App routes cover authentication, onboarding, dashboard, team invitations, billing, analytics, API-key management, audit logs, organization settings, profiles, notifications, and Stripe webhooks.
- Four SQL migration files are present.
- No package lockfile, test script, or test/spec paths were present in the pinned snapshot. Generate and commit a lockfile, then add tests for auth, tenancy boundaries, invitation flows, billing webhooks, and RLS.

### Database migration inventory

1. `001_initial_schema.sql` — profiles, organizations, organization members, invitations, subscriptions, notifications, indexes, updated-at triggers, helper functions, RLS policies, and profile creation on Auth signup.
2. `002_onboarding.sql` — documentation of onboarding middleware behavior; it does not add schema objects.
3. `003_notifications_triggers.sql` — organization-member notification trigger, API-key table, and webhook table.
4. `004_audit_log.sql` — append-only audit-log table, read policy for owners/admins, and an audit-event helper function.

### Setup dependencies

A deployment needs a Supabase project with the migrations applied, Supabase URL and anon key, server-only service-role key, Stripe secret/public keys and webhook secret/price IDs, Resend API key/from address, and the production application URL. Google OAuth also needs provider configuration in Supabase Auth when enabled.

### Initial code-review notes — resolve before production

- **The invitation acceptance RPC is missing from the copied migrations:** `app/api/invitations/accept/route.ts` calls `supabase.rpc('accept_invitation')`, but none of the four SQL migrations defines that function. Unless it is provisioned outside this repository, accepting an invitation will fail. Add and test the function in a versioned migration; it should validate token, expiry, invited email, current user, and org membership atomically.
- **The notifications schema is inconsistent across the SQL and API layers:** migration 001 creates `notifications.body` and `notifications.read_at`; it does not create `message`, `read`, or `org_id`. But the notification API selects `message` and `read`, and updates `read`; migration 003's member-join trigger inserts `org_id` and `message`. The notification API and member-join trigger therefore need a coordinated schema/code migration before these paths can work.
- **API-key update policy is broader than its comment:** the policy comment says only `revoked_at` should be updated, but the RLS policy does not limit the updated columns. Enforce column-level privileges or a database trigger/function that restricts the permitted mutation.
- **Webhook secret protection is an application responsibility:** the table stores `secret TEXT`; the comment says to encrypt it in the application layer. Verify encryption at the application layer, restrict read access, and ensure plaintext secrets are never returned to client-facing queries.
- **Subscription status values need mapping:** the database CHECK constraint allows `trialing`, `active`, `past_due`, `canceled`, and `incomplete`; the webhook writes Stripe subscription status directly. Map or handle other Stripe states explicitly so statuses such as `unpaid`, `paused`, or `incomplete_expired` do not cause webhook persistence failures.
- The checkout route accepts a client-supplied `priceId`; validate it against a server-side allow-list of configured Stripe price IDs before creating a session.
- The Stripe webhook awaits subscription upserts but does not inspect the returned Supabase error object. Verify every database write and return a retryable non-2xx response on failure so Stripe can retry instead of receiving a false success.
- Review all `SECURITY DEFINER` functions, their owners and search paths, and test RLS with separate owner/admin/member/viewer accounts. The source files alone do not prove that deployed Supabase policies are configured correctly.

These findings come from reading the pinned SQL and application files. No migrations have been applied to a live Supabase project.

---

## 3. Mercur — multi-vendor marketplace monorepo

**Location:** `external-vendor/mercur/`
**Declared license:** MIT for the open-source core (the repository README describes separate Enterprise modules/services).
**Pinned package line:** `2.4.2-canary.9`
**Primary purpose:** A headless marketplace platform built on Medusa, with vendor onboarding, multi-vendor catalog/offers, commissions, payouts, and separate admin/vendor/storefront applications.

### Workspace structure found

- `apps/api` — Medusa backend and marketplace API.
- `apps/storefront` — Next.js storefront.
- `apps/admin-test` — Vite admin application.
- `apps/vendor` — Vite vendor application.
- `packages/core` — Mercur core plugin and marketplace modules.
- `packages/admin`, `packages/vendor` — dashboard applications/packages.
- `packages/client`, `packages/types` — API client and shared types.
- `packages/dashboard-sdk`, `packages/dashboard-shared` — dashboard SDK/shared components.
- `packages/cli`, `packages/create-mercur-app` — CLI and app scaffolding.
- `packages/plugins/stripe-connector` — Stripe Connect and payout integration.
- `packages/plugins/magento2-connector` — Magento connector.
- `integration-tests`, `e2e-tests` — automated test suites. The integration suite contains HTTP tests across sellers, offers, commissions, payouts, orders, product edits, product attributes, reviews, permissions, Magento webhooks, and Stripe/payment flows; Playwright E2E tooling is included separately.
- `templates`, `registry`, `static` — starter templates and registry assets.
- A Bun lockfile is present, alongside approximately 244 files in test-related directories or with test/spec naming across the snapshot. The presence of tests is evidence of coverage, not proof that they pass in a new environment.

### Core marketplace modules found

The core module tree contains:
- seller and vendor UI (seller status, members, invitations, professional/payment details, seller addresses)
- commissions (commission rates, values, rules, and providers)
- offers (seller-specific product/variant offers, SKU/EAN/UPC, inventory controls, shipping profiles, offer conditions)
- payouts (payout accounts, payout/reversal records, provider abstraction)
- product attributes and product edits (including review/approval flows)
- media, custom fields, promotion costs, and reviews
- telemetry, code generation, and admin UI support

### Runtime and infrastructure

- Bun workspace package manager (root manifest pins Bun 1.3.8) and Turborepo.
- PostgreSQL and Redis.
- Medusa framework pinned through root dependency overrides (2.22.3).
- Backend config at `apps/api/medusa-config.ts`.
- Stripe payment/payout modules are conditionally included when `STRIPE_SECRET_KEY` is configured.
- Redis-backed cache, event bus, workflow engine, and locking providers are configured.
- Local file storage is the default file provider unless a public file backend URL is supplied.

The README lists Node.js >=20, PostgreSQL >=13, Redis, and Bun (recommended). The root package manifest says Node >=18; use the stricter README requirement of Node 20+ as the starting point and verify compatibility with the pinned package versions.

### Initial code-review notes — resolve before production

- **Critical default secrets:** `apps/api/medusa-config.ts` defaults `JWT_SECRET` and `COOKIE_SECRET` to `supersecret`. Production deployment must explicitly set long, random, separately managed values; startup should ideally fail closed when they are missing.
- **File URL configuration:** the local file provider defaults to `http://localhost:9000/static`. Set `FILE_BACKEND_URL` to the publicly reachable production origin or uploaded asset URLs may point to localhost.
- Stripe Connect, payout alerts, notification callbacks, CORS origins, PostgreSQL, Redis, and storefront/vendor/backend URLs require environment-specific setup and webhook verification.
- The snapshot is a monorepo, not a one-command production deployment. Build and test the relevant workspaces with the required services before selecting it for reuse.

No package installation, database migration, service startup, or automated test run has been performed as part of this read-only catalog.

---

## Suggested study order

1. **Supabase SaaS Auth** — smaller surface area; study organization model, RLS, invitations, billing, and fix the migration/policy issues first.
2. **Mkdirs** — study the directory/content model, Sanity adapter, Auth.js, and Stripe submission flow.
3. **Mercur** — study the monorepo modules in sequence: API/core → seller/offer/commission → payout/Stripe → admin/vendor clients → storefront → tests.

## Operating rule for this library

Keep each source directory pinned and unmodified. Put any future evaluation notes, local experiments, compatibility adapters, or derived implementations in separate folders/files. Do not overwrite the vendor snapshots, combine their dependencies, or connect them to MantiqatiX unless explicitly requested.
