# P1 — Reusable Foundation Hardening

**Branch:** `phase/p1-reusable-foundation`
**Started:** 2026-12-03
**Status:** In progress
**Boundary:** This work remains an independent reusable library. It is not an integration with MantiqatiX.

## Objective

Turn the P0 source-acquisition baseline into reusable, independently validated capabilities. Preserve every upstream snapshot under `external-vendor/` byte-for-byte; all remediation belongs in separately named derived implementations or generic templates.

## P1 acceptance rules

- No source snapshot is edited in place.
- No project-specific credentials, URLs, branding, or database IDs are introduced into generic templates.
- A feature is marked complete only with executable tests or a documented external verification result.
- Build success alone does not certify authentication, authorization, RLS, billing, webhooks, deployment, backups, or production readiness.
- License and provenance metadata accompany every derived source.

## Work packages

### P1.1 — Supabase SaaS Auth derived implementation

Priority: **P1 / security and correctness**

1. Reconcile the missing `accept_invitation` RPC with a versioned migration. Validate the authenticated user, token, expiry, invited email, organization membership, and single-use semantics atomically.
2. Reconcile notification schema, trigger, and API contracts. Use one canonical set of columns and test create/list/read transitions.
3. Restrict API-key mutation so clients cannot alter ownership, key hashes, scopes, or metadata when only revocation is intended.
4. Restrict webhook secret access to server-only code and verify webhook writes fail closed on database errors.
5. Review every `SECURITY DEFINER` function for fixed `search_path`, least privilege, and explicit authorization.
6. Generate database types from the reviewed schema; type SSR cookie callbacks; fix Next.js route parameter typing and React Email peer compatibility.
7. Commit a real `package-lock.json` for the derived Supabase app and switch CI to `npm ci`. The branch-scoped bootstrap workflow now generates and verifies the lockfile, but the file and clean-install evidence remain pending.
8. Add tests for invitation lifecycle, tenant isolation, notification lifecycle, API-key ownership/revocation, billing authorization, webhook idempotency, and RLS policies.

**Exit evidence:** clean install, TypeScript, production build, migration application on a disposable Supabase database, passing automated authorization/RLS/webhook tests, and a recorded list of remaining external configuration requirements.

### P1.2 — Mkdirs derived implementation

Priority: **P1 / application security**

1. Replace interpolated GROQ values with parameterized query values.
2. Derive Stripe plan and Price ID from a server-side allow-list.
3. Verify paid status, actual line items, amount/currency, listing ownership, and expected metadata before granting paid listing state.
4. Make webhook order creation idempotent under duplicate and concurrent delivery; handle asynchronous payment events and partial downstream failures.
5. Resolve static-analysis diagnostics only in the derived copy; do not run mutating lint commands against the preserved vendor source.
6. Add tests for auth, listing ownership, GROQ parameterization, payment state transitions, webhook replay, and publish status.

**Implementation evidence recorded (2026-12-03)**

- The independent working copy exists at `derived/mkdirs/`; upstream source remains at `external-vendor/mkdirs/` and its blob hashes have not been modified by this remediation.
- `src/lib/groq/item-query-builder.mjs` is used by `src/data/item.ts#getItems()`. Search text, collection/category slugs, tags and featured filters are sent as GROQ parameters; sort identifiers are allow-listed and page offsets/page sizes are bounded.
- `src/lib/payment-security.ts` resolves only the server-side `STRIPE_PRO_PRICE_ID` / `STRIPE_SPONSOR_PRICE_ID` allow-list and validates completed/paid Checkout sessions, ownership, customer binding, configured price, a single line item, quantity, currency and totals.
- `src/actions/create-checkout-session.ts` verifies that the signed-in user owns the item and creates Checkout with a deterministic idempotency key.
- `src/app/api/webhook/route.ts` verifies the raw-body Stripe signature, retrieves the real Stripe line items, validates server-side plan/customer/owner bindings, and uses deterministic order IDs plus Sanity transactions/revision checks for retry and concurrency handling.
- `tests/payment-security.test.ts` and `src/lib/groq/item-query-builder.test.mjs` are wired into `pnpm test`. The PR workflow now includes a dedicated `mkdirs-derived` job that installs from the pinned pnpm lock, runs these tests, checks the changed security files with Biome, and performs a production build from an isolated temporary copy.
- **Remaining verification:** current-head GitHub Actions must pass. No live Sanity project, Stripe test-mode account, webhook delivery/replay, transaction race, email provider, or deployed environment has been exercised. Webhook retry/concurrency behavior remains code-reviewed, not externally certified.

**Exit evidence:** frozen dependency install, read-only lint, production build using controlled non-production Sanity configuration or deterministic fixtures, and passing security/regression tests.

1. Replace interpolated GROQ values with parameterized query values.
2. Derive Stripe plan and Price ID from a server-side allow-list.
3. Verify paid status, actual line items, amount/currency, listing ownership, and expected metadata before granting paid listing state.
4. Make webhook order creation idempotent under duplicate and concurrent delivery; handle asynchronous payment events and partial downstream failures.
5. Resolve static-analysis diagnostics only in the derived copy; do not run mutating lint commands against the preserved vendor source.
6. Add tests for auth, listing ownership, GROQ parameterization, payment state transitions, webhook replay, and publish status.

**Exit evidence:** frozen dependency install, read-only lint, production build using a controlled non-production Sanity project or deterministic fixtures, and passing security/regression tests.

### P1.3 — Mercur derived deployment validation

Priority: **P1 / operational readiness**

1. Remove insecure production secret fallbacks; fail startup when required secrets are missing or weak.
2. Verify public file storage URL, PostgreSQL, Redis, CORS, app URLs, Stripe Connect and payout callbacks.
3. Ensure demo identities and seed credentials cannot be exposed in deployed environments.
4. Run upstream build, integration, and E2E suites in an isolated staging environment.

**Exit evidence:** reproducible install/build, passing integration/E2E suite, deployment configuration review, and documented rollback/staging evidence.

### P1.4 — Generic reusable capability packs

Priority: **P1 / reuse**

1. Add a runnable provider-neutral authentication/session example with server-side authorization and tests.
2. Add a Supabase adapter example with separate public/server-admin clients, versioned migrations, RLS policies, and disposable-database tests.
3. Add executable webhook and background-worker examples with signature validation, idempotency persistence, bounded retries, and dead-letter behavior.
4. Add deterministic lockfile/clean-install conventions to JavaScript starter workflows.
5. Add static-site accessibility/link checks and Docker build/security checks.

## Execution order

1. P1.1 database and authorization blockers.
2. P1.1 type/build reproducibility and regression tests.
3. P1.2 payment and query security blockers.
4. P1.3 production secret/configuration and isolated runtime validation.
5. P1.4 generic capability packs and workflow coverage.

## Current verified baseline (2026-12-03)

- Three upstream snapshots are preserved: Mercur (7,313 files), Mkdirs (422), Supabase SaaS Auth (67); 7,802 upstream files total.
- Snapshot path/mode/type/blob integrity was verified with zero missing or mismatched files.
- Static-site, React/Vite, Next.js, Node API, and Python API starter checks passed in the recorded template workflow.
- Supabase SaaS Auth derived build/type validation has known failures; Mkdirs has static-analysis and controlled-build gaps.
- No live deployment, live payment, live email delivery, production database, or production backup/restore has been certified.

## Status ledger

| Work package | Status | Evidence |
|---|---|---|
| P1.1 Supabase derived implementation | In progress | Migrations 001–014 keep tenant helpers in a private schema, harden tenant-role and invitation writes, require confirmed invitation email, preserve pending invitations for existing members, protect notifications, serialize workspace creation and last-owner changes, restrict organization plan writes, and isolate API-key verifiers and webhook secrets from browser roles. Migration 014 enforces immutable Stripe subscription tenant/customer bindings at the database write boundary, including `ON CONFLICT DO UPDATE` webhook upserts. CI runs schema, RLS, tenant-isolation, and P1 SQL regression tests, including a real concurrent workspace-bootstrap race test; latest result is pending. |
| P1.2 Mkdirs derived implementation | In progress | Derived copy has parameterized, bounded GROQ item-list construction wired into `getItems()`, server allow-listed Stripe Price IDs, checkout owner/customer/amount/line-item validation, and deterministic webhook order IDs with atomic Sanity fulfillment. New PR CI job runs GROQ and payment-security tests, targeted Biome checks, and a production build; current-head CI and live/test-mode integration evidence are still pending. |
| P1.3 Mercur isolated validation | Not started in this phase | Upstream CI evidence only; destination runtime validation pending |
| P1.4 Generic capability packs | Not started in this phase | Existing guides are not complete runnable modules |

## Latest P1.1 implementation update (2026-12-03)

- Removed the redundant second `005` migration; the original `005_security_consistency.sql` remains the sole migration for notification schema consistency and API-key revocation guards.
- Kept the migration sequence unique and ordered through `014_immutable_stripe_subscription_binding.sql`: migration 011 serializes initial workspace creation, migration 012 reserves webhook endpoint and signing-secret management for `service_role`, migration 013 exposes only safe API-key metadata while keeping key hashes unreadable to browser roles, and migration 014 makes persisted Stripe subscription tenant/customer bindings immutable.
- Moved custom tenant lookup functions out of Supabase-managed `auth` into a non-exposed `private` schema, with explicit grants for authenticated RLS evaluation and no anonymous access.
- Pinned security-definer and trigger function search paths, made authorization guard triggers explicitly invoker-only, narrowed organization membership and invitation role changes, and revoked direct notification insert/delete privileges.
- Invitation acceptance now checks the canonical `auth.users` email and confirmation state, locks the invitation row, preserves pending invitations for existing members, and prevents a consumed token from recreating a removed member. Migration 009 normalizes token case and further hardens notification read-state transitions.
- The canonical `p1_security.test.sql` regression suite covers invitation success/retry/mismatch/expiry/unverified email, unauthorized invitation creation, role escalation, last-owner protection, API-key immutability/one-way revocation/trusted usage updates, notification integrity, and function/table grants.
- Added `.github/workflows/p1-supabase-lockfile-bootstrap.yml` to generate and test the derived app's npm lockfile. Its write step is pinned to `phase/p1-reusable-foundation`, rejects runs from other branches, and retries fast-forward pushes; the main validation workflow remains on `npm install` until the file is committed.
- The disposable PostgreSQL CI workflow applies migrations in order and runs schema contracts, authenticated RLS isolation, and the P1 regression suite. The notification trigger and policy are replaced in migration 009 without leaving duplicate trigger/policy definitions. Latest CI evidence for the newest commit is pending; do not mark P1.1 complete yet.

## Latest security follow-up (2026-12-03)

- Added per-organization row locking before the last-owner count in both owner demotion and owner removal paths. Added a regression assertion that the guard function retains this serialization lock.
- Added migration 010 to revoke broad client UPDATE on organizations and grant authenticated users only the editable profile columns (name, slug, logo_url). The subscription plan, IDs, and creation metadata remain non-writable by untrusted clients; service-role server operations retain their existing privileges.
- Added migration 011 to serialize concurrent first-workspace creation by locking the authenticated `auth.users` row before checking existing memberships.
- Added migration 012 to remove the broad organization-admin webhook policy and revoke all direct webhook-table access from `PUBLIC`, `anon`, and `authenticated`; `service_role` retains CRUD and secret access.
- Added migration 013 to expose safe API-key metadata while denying browser reads of `key_hash`, retaining only the permitted insert columns and one-way `revoked_at` update. Regression tests prove these client/service boundaries.
- Extended P1 SQL regression coverage to prove that an authenticated owner can update the organization name but cannot update the subscription plan.
- These are code changes awaiting the fresh disposable database and application CI run. Do not mark the P1 security gate passed until GitHub Actions succeeds on the current head.

## Credential access boundaries — 2026-12-03

- Migration 011 serializes initial workspace creation by locking the authenticated user's canonical `auth.users` row before checking memberships and inserting the first organization/owner membership.
- Migration 012 removes browser access to `public.webhooks`, revokes all direct privileges from `PUBLIC`, `anon`, and `authenticated`, and reserves webhook endpoint/secret CRUD for `service_role`.
- Migration 013 exposes only safe API-key metadata to authenticated users, keeps `key_hash` inaccessible to browser roles, removes client-side key creation grants, and permits only one-way `revoked_at` updates. The existing API route creates keys through `createAdminClient()`.
- P1 regression coverage now checks API-key verifier grants, browser-side insert denial, safe metadata/revocation grants, webhook browser denial and service-role access, and workspace-bootstrap serialization.
- The original webhook-table comment calls for application-layer encryption. No encryption/decryption implementation or KMS/key-management evidence has yet been verified; encryption at rest and secret rotation remain P1.1 verification requirements.
- These migrations and regression updates still require a fresh successful disposable-database CI run on the latest PR head. They have not been run against a live Supabase project.

## Explicit exclusions

- Do not merge this repository or its runtime modules into MantiqatiX.
- Do not modify `external-vendor/` source snapshots.
- Do not mark any application production-ready based only on repository CI or template builds.
- Do not add live credentials or connect to a user's production services as part of this phase.

## P1.1 Stripe tenant-binding hardening — 2026-12-03

- The Stripe webhook previously selected `checkout.session.client_reference_id` before the existing subscription-to-organization mapping. A later event with a conflicting reference could therefore attempt to move a subscription between tenants.
- Added `lib/billing/resolve-org-id.mjs`: validates organization references as UUIDs, rejects conflicting references from the persisted subscription, Stripe subscription metadata and checkout session, and preserves the existing tenant binding.
- Updated the Stripe webhook to use the resolver before the privileged subscription upsert. Any mismatch throws and the webhook returns a failure response rather than writing a cross-tenant reassignment.
- Added five focused Node.js regression tests for consistent references, conflicting existing/subsequent references, conflicting new-subscription references, single-reference resolution, and missing/malformed references.
- Added the regression test command to the derived package and invoked it from the active root-level `.github/workflows/derived-supabase-validation.yml` workflow. The nested workflow copy under the derived package is not treated as an automatically discovered GitHub Actions workflow.
- **Verification status:** committed to `phase/p1-reusable-foundation`; fresh GitHub Actions execution is required for this exact head. This is not a live Stripe test-mode integration test and does not complete the entire P1.1 gate.

## P1.1 workspace-bootstrap concurrency guard — 2026-12-03

- Added migration `011_serialize_organization_bootstrap.sql`. The `create_organization_with_owner(text)` SECURITY DEFINER RPC now locks the authenticated user's canonical `auth.users` row before checking existing memberships and creating the organization/owner membership.
- The same function's explicit execute grant remains limited to `authenticated`; its fixed empty search path is retained.
- Extended `p1_security.test.sql` to fail when the user-row lock or membership guard is absent.
- **Verification limit:** the new SQL assertion verifies the lock is present in the deployed function definition. A true two-session race test is still required before claiming concurrent runtime behavior is fully verified.

## P1.1 database-enforced Stripe binding — 2026-12-03

- Added migration `014_immutable_stripe_subscription_binding.sql`. Once a subscription has a non-null Stripe subscription ID, updates cannot change its organization, Stripe subscription ID, or Stripe customer ID.
- The guard runs on the database write path, so it also rejects a conflicting `INSERT ... ON CONFLICT DO UPDATE` from two concurrent webhook deliveries; application-side lookup/validation alone cannot provide this guarantee.
- Added regression assertions that a bound subscription rejects organization, customer and subscription-ID reassignment while still accepting legitimate lifecycle status updates.
- The focused Node.js tenant-reference unit suite was independently executed in the local validation container on Node.js 22.16.0: **5/5 passed**.
- **Still awaiting evidence:** migration replay, full SQL/RLS tests, the two-session PostgreSQL concurrency harness, TypeScript/build, Dependency Review and CodeQL must all finish successfully on the latest PR head. No live Stripe/Supabase credentials or production data were used.
