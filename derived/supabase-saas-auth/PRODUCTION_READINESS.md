# Supabase SaaS Auth — Hierarchical Production Readiness

This file tracks the standalone package at `derived/supabase-saas-auth/`.
It is intentionally independent of MantiqatiX and is not a production certification.

## Latest verified CI evidence

Reviewed PR #15 head: `cc97a6d1af4d681b4a7e81dec8e6a1e5450b8bc3`.

The completed workflow for that commit passed Supabase config validation, local stack startup, full migration replay, SQL privilege checks, pgTAP database tests, lint, TypeScript, production build, package-level high-severity npm audit, repository baseline validation and CodeQL.

This evidence applies to that exact commit. It does not establish successful two-session concurrency tests, hosted provider configuration, clean extraction, or production readiness.

## Level 0 — Independent package

- [x] Package is isolated under `derived/supabase-saas-auth/`.
- [x] No application-level merge into MantiqatiX.
- [x] Upstream/vendor source snapshots are not modified by the hardening work.
- [ ] Verify extraction into a clean, separate repository.
- [x] Add an isolated local Supabase configuration using PostgreSQL 17 and local SMTP.
- [x] Convert database migration filenames to the CLI-compatible 14-digit timestamp format; move the middleware-only onboarding note out of the migration directory.
- [ ] Commit and verify a reproducible package lockfile; the package currently has no committed lockfile.

## Level 1 — Core domains

### 1. Database and tenant security

#### 1.1 Schema and migrations
- [x] Initial schema and migrations 003–019 statically reviewed.
- [x] Migration 020 removes direct EXECUTE grants from trigger-only functions.
- [x] Migration 021 prevents duplicate invitation acceptance from consuming a pending invite.
- [x] Migration 022 serializes owner demotion/deletion checks through an organization-row write.
- [x] Add a CI workflow step to replay the complete migration chain on a disposable local Supabase stack.
- [x] Confirm the CI migration replay succeeds on reviewed PR #15 head `cc97a6d`.
- [ ] Validate legacy invitation role constraints against representative legacy rows in a controlled test database.
- [ ] Verify organization deletion cascades with the owner guard enabled.

#### 1.2 RLS and database privileges
- [x] RLS enabled on the core tenant tables in the migration design.
- [x] RLS helper functions moved to the non-exposed `app_private` schema; authenticated-only usage/execute grants are defined and checked.
- [x] Tenant membership helper uses a set-returning subquery in RLS policy evaluation, not `ANY()` against a set-returning function.
- [x] Column-level protections reviewed for profiles, invitations, API keys, notifications, organizations, and webhooks.
- [x] SQL privilege regression script extended.
- [x] SQL privilege regression script passed in the disposable local CI database on reviewed PR #15 head.
- [x] pgTAP tenant/invitation/notification test suite passed in that local CI database.
- [ ] Run two-session owner-removal tests under READ COMMITTED and REPEATABLE READ.

#### 1.3 Database test coverage
- [x] Added `supabase/tests/rls_invitation_notifications.test.sql`.
- [x] Add local database lifecycle and pgTAP scripts for Supabase CLI v3.
- [x] Wire `supabase db reset`, `supabase db query --file`, and `supabase test db` into the parent-repository CI workflow.
- [x] Confirm local migration replay, SQL privilege checks and pgTAP integration workflow pass on reviewed PR #15 head.
- [x] Document the two-session owner-removal test procedure.
- [ ] Execute it under READ COMMITTED and REPEATABLE READ.
- [ ] Add tests for invitation expiry, email mismatch, token reuse, and parallel acceptance.

### 2. Authentication and identity

#### 2.1 Sign-in and session lifecycle
- [ ] Audit signup, email confirmation, password reset, OAuth callback, logout, and session refresh end-to-end.
- [x] Update Supabase CLI type-generation commands for CLI v3.
- [ ] Verify redirect allowlists and production callback URLs.
- [ ] Test account deletion and session revocation policy.

#### 2.2 Profiles and onboarding
- [x] Profile write privileges narrowed to display name and avatar.
- [x] Onboarding completion is server-controlled after membership creation.
- [ ] Test signup profile trigger, missing-profile recovery, and onboarding rollback behavior.

#### 2.3 Team invitations
- [x] Server-side token retrieval only.
- [x] Invitation role allowlist and narrow write grants.
- [x] Duplicate membership acceptance guard.
- [x] Run the current invitation-related pgTAP cases successfully in local CI.
- [ ] Test invitation expiry, email mismatch, token reuse and parallel acceptance comprehensively.
- [ ] Test email delivery retries and concurrent reissue behavior.

### 3. Billing and subscriptions

Detailed findings and test matrix: [BILLING_AUDIT.md](BILLING_AUDIT.md).

#### 3.1 Checkout and billing portal
- [x] Owner/admin authorization reviewed.
- [x] Price IDs are allowlisted from server environment.
- [x] Existing manageable subscriptions are directed to the portal.
- [ ] Add a database-backed checkout reservation or equivalent concurrency control.
- [ ] Test repeated and concurrent checkout creation.
- [ ] Test monthly/annual plan selection and customer reuse.

#### 3.2 Stripe webhooks
- [x] Signature verification reviewed.
- [x] Subscription/customer tenant association checks reviewed.
- [x] Subscription updates retrieve current Stripe state before persistence.
- [ ] Add explicit webhook event processing/idempotency records and retry semantics.
- [ ] Test duplicate, delayed, and out-of-order events in Stripe test mode.
- [ ] Verify plan downgrade/grace-period policy for past-due subscriptions.

### 4. API and application security

#### 4.1 API routes
- [x] Invitation, profile, notifications, API-key, checkout, portal, auth-trigger, and Stripe webhook routes inspected statically.
- [ ] Complete route-by-route authorization and malformed-input tests.
- [ ] Add rate limits to sensitive public endpoints.
- [ ] Verify consistent no-store/cache headers for sensitive responses.

#### 4.2 API keys and outbound webhooks
- [x] API keys are hashed and revealed once; revocation-only mutation guard reviewed.
- [x] Browser access to webhook signing secrets is restricted.
- [ ] Verify API-key authentication middleware before advertising API keys as usable credentials.
- [ ] Implement outbound webhook delivery, retries, signing, and management UI before claiming webhook delivery is complete.

### 5. Build, CI, and release engineering

- [x] Parent-repository workflow exists for the nested package.
- [x] JSX lint errors in application and email templates, plus unused imports, were corrected on a separate quality branch.
- [x] Next.js is pinned to 15.5.29 and eslint-config-next to the same release line.
- [x] React Email migrated to v6.11.18 and Zod migrated to 4.6.7.
- [x] Supabase CLI upgraded to v3.5.0; local config uses PostgreSQL 17.
- [x] PostCSS, sharp, and tar patched dependency versions configured.
- [x] Supply-chain findings and limitations documented in [SUPPLY_CHAIN_AUDIT.md](SUPPLY_CHAIN_AUDIT.md).
- [x] Package-level `npm audit --audit-level=high` passed on reviewed PR #15 head.
- [ ] Verify GitHub Dependency Graph availability independently; the action is configured with `continue-on-error`.
- [x] Add database integration tests to a disposable local Supabase stack in CI.
- [x] Confirm the local database integration, lint, typecheck and production-build jobs passed on reviewed PR #15 head.
- [ ] Commit and verify a reproducible package lockfile, then replace `npm install` with `npm ci`.
- [ ] Verify deployment configuration in a clean independent repository.
- [ ] Complete dedicated secret scanning and resolve any findings.

## Level 2 — Release gates

| Gate | Current state | Evidence required to pass |
|---|---|---|
| Schema/migrations | Local CI replay passed | Legacy-row review and clean extraction validation |
| RLS/privileges | Local SQL checks and pgTAP passed | Two-session owner concurrency and broader negative tests |
| Owner concurrency | Pending | Two-session tests pass at both isolation levels |
| Authentication | Pending | End-to-end auth lifecycle tests pass |
| Invitations | Partial | Expiry, email mismatch, token reuse, parallel acceptance and delivery retries pass |
| Billing | Review in progress | Stripe test-mode scenarios and idempotency tests pass |
| API security | Review in progress | Route-level authorization, abuse and cache-header tests pass |
| CI/build | Passed on reviewed PR #15 head | Re-run after every subsequent source change |
| Supply chain | Partial | Committed lockfile, `npm ci`, verified dependency-review configuration and fresh audit |
| Independent reuse | Pending | Clean extraction, install, configuration and startup pass |
| Production certification | **Blocked** | Every required gate above passes |

## Current change stack

- PR #4: baseline Supabase SaaS Auth hardening.
- PR #5: trigger-only function execution guards.
- PR #14: invitation consistency, owner-removal serialization, and initial pgTAP coverage.
- PR #15: lint/build, patched dependency tree, timestamped Supabase migrations, and local database integration in CI.

All four are draft/unmerged work. The changes have not been applied to a live Supabase project.
