# Supabase SaaS Auth — Hierarchical Production Readiness

This document tracks the standalone package at `derived/supabase-saas-auth/`.
It is intentionally independent of MantiqatiX. This is an evidence-based work log, not a production certification.

## Latest verified CI evidence

### Run 316 — schema/security/build baseline
- [Run 316](https://github.com/MantiqatiX/New-production-code/actions/runs/47187540216), commit `30cfb9b90b460e7be5c398f7287ded74c079e91e`.
- Both jobs passed: clean `npm ci`, local Supabase startup/reset, generated database types, ESLint, TypeScript, production build, privilege/RLS SQL checks, and the two-session owner-removal harness.

### Run 318 — password-recovery PKCE callback
- [Run 318](https://github.com/MantiqatiX/New-production-code/actions/runs/47190485570), commit `8a81e0fed50b764fef061e72936e1a4c2cab74f6`.
- Both jobs passed after password-recovery links were routed through `/auth/callback` for server-side PKCE code exchange.

### Run 321 — session-cookie preservation and documentation
- [Run 321](https://github.com/MantiqatiX/New-production-code/actions/runs/47191057992), commit `8ca57ec85591e390313325304c14afd11ea34a07`.
- Both jobs passed, verifying migration replay, privilege/RLS/concurrency checks, ESLint, TypeScript, and production build after `proxy.ts` was changed to preserve Supabase refresh cookies on redirects and unauthenticated API responses.

### Run 324 — profile creation and atomic first-workspace onboarding
- [Run 324](https://github.com/MantiqatiX/New-production-code/actions/runs/47192019353), commit `6e8e98f5ee4fc3b2d66fe46d794444b4d1598cf5`.
- Both jobs passed. The functional SQL suite now checks signup profile-trigger creation under the new user's own RLS identity, first-organization owner membership and onboarding completion, and rollback when organization creation fails on a duplicate slug.

### Run 327 — invitation lifecycle assertions and sensitive response caching
- [Run 327](https://github.com/MantiqatiX/New-production-code/actions/runs/47193057722), commit `fe9a8b3c59ad1b828a2e03d24460c9542357f7c5`.
- Both jobs passed. The SQL suite checks invitation email mismatch, expiry, successful acceptance, resulting membership/onboarding, and token reuse rejection through the supported RPC rather than bypassing the intentionally restricted invitation-table privileges.
- Authenticated and sensitive API JSON responses now use a shared `noStoreJson` helper that sets `Cache-Control: private, no-store, max-age=0`.

### Verification boundary
- These CI checks run against disposable local Supabase containers and placeholder build environment values. They do not verify real OAuth provider settings, confirmation/recovery email delivery, Stripe test-mode behavior, remote Supabase dashboard settings, or production secrets.
- A clean package extraction into a separate directory/repository, followed by an isolated install and startup, has not yet passed CI.

## Framework upgrade branch

- [x] Next.js 16.5.0 and React/React DOM 19.3.1 are pinned in the isolated upgrade branch.
- [x] Node.js 24 is configured for package workflows.
- [x] ESLint 10.16.0 is pinned with the Next.js 16 flat configuration.
- [x] Request/session entrypoint migrated from `middleware.ts` to `proxy.ts`.
- [x] Complete lint, TypeScript, and production build on the verified branch head (CI run 316).

## Level 0 — Independent package

- [x] Package is isolated under `derived/supabase-saas-auth/`.
- [x] No application-level merge into MantiqatiX.
- [x] Upstream/vendor source snapshots remain untouched by this hardening work.
- [ ] Verify extraction into a clean, separate repository (an isolated extraction/install/database/build workflow is being added).
- [x] Commit a reproducible package lockfile (`package-lock.json`).
- [x] Verify clean dependency installation with `npm ci` in CI.
- [ ] Verify full application startup from a fresh independent clone.

## Level 1 — Core domains

### 1. Database and tenant security

#### 1.1 Schema and migration chain
- [x] Initial schema and migrations 003–019 statically reviewed.
- [x] Migration 020 removes direct EXECUTE grants from trigger-only functions.
- [x] Migration 021 prevents browser reads of stored API-key digests.
- [x] Migration 022 preserves pending invitations when an existing member tries to accept.
- [x] Migration 023 serializes owner demotion/removal through the parent organization row.
- [x] Migration 024 moves tenant RLS helpers into the non-exposed `private` schema and updates the policies that call them.
- [x] Supabase CLI timestamp naming is used for the complete migration chain.
- [x] A successful CI run replayed migrations 001–021 before migrations 022–024 were added.
- [x] Replay all 24 timestamped migrations on the verified branch head; CI run 316 completed the local database reset successfully.
- [ ] Verify organization deletion cascades with the owner guard enabled.
- [ ] Validate legacy invitation role constraints after reviewing existing data.

#### 1.2 RLS and privilege regression
- [x] RLS is enabled on core tenant tables in the migration design.
- [x] Column-level protections reviewed for profiles, invitations, API keys, notifications, organizations, and webhooks.
- [x] Privilege regression script checks RLS, sensitive columns, RPC grants, and trigger-only functions.
- [x] Functional rollback-only SQL suite covers tenant isolation, profile boundaries, invitation/webhook/API-key secrets, notification acknowledgements, existing-member invitation handling, membership identity, and last-owner protection.
- [x] Two-session owner-removal harness added for and executed successfully at READ COMMITTED and REPEATABLE READ in CI runs 316, 321, 324, and 327.
- [x] Re-ran privilege and functional SQL checks against the complete 24-migration chain in CI runs 316, 321, 324, and 327.

### 2. Authentication and identity

#### 2.1 Sign-in and session lifecycle
- [x] Static audit of email/password signup and login, Google OAuth initiation, callback code exchange, password recovery, and client sign-out.
- [x] Password-recovery links return through `/auth/callback` so the PKCE code is exchanged before `/reset-password` is shown.
- [ ] Exercise signup, confirmation email, password reset, OAuth callback, logout, and session refresh end-to-end against an isolated Supabase Auth stack.
- [ ] Verify redirect allowlists and production callback URLs in the remote Supabase Auth configuration.
- [ ] Decide and implement account deletion and global session-revocation policy; account deletion is not currently included in the starter.

#### 2.2 Profiles and onboarding
- [x] Profile writes are narrowed to display name and avatar.
- [x] Onboarding completion is server-controlled after membership creation.
- [x] Test signup profile trigger, first-workspace owner membership, onboarding completion, and atomic rollback on workspace creation failure in CI run 324.
- [ ] Test missing-profile recovery for legacy accounts.

#### 2.3 Team invitations
- [x] Invitation bearer-token retrieval is server-side only.
- [x] Invitation role allowlist and narrow write grants.
- [x] Existing members cannot consume pending invitations.
- [x] Execute invitation lifecycle regression checks for expiry, email mismatch, successful acceptance, membership/onboarding, and token reuse in CI run 327.
- [ ] Test parallel acceptance/reissue and email delivery retries.

### 3. Billing and subscriptions

#### 3.1 Checkout and billing portal
- [x] Owner/admin authorization reviewed.
- [x] Price IDs are allowlisted from server environment.
- [x] Existing manageable subscriptions are directed to the billing portal.
- [ ] Add checkout reservation/concurrency control.
- [ ] Test repeated and concurrent checkout creation.
- [ ] Test monthly/annual plan selection and customer reuse.

#### 3.2 Stripe webhooks
- [x] Signature verification reviewed.
- [x] Subscription/customer tenant association checks reviewed.
- [x] Subscription updates retrieve current Stripe state before persistence.
- [ ] Add explicit webhook event processing/idempotency records and retry semantics.
- [ ] Test duplicate, delayed, and out-of-order events in Stripe test mode.
- [ ] Verify plan downgrade and grace-period policy for past-due subscriptions.

### 4. API and application security

#### 4.1 API routes
- [x] Invitation, profile, notification, API-key, checkout, portal, auth-trigger, and Stripe webhook routes inspected statically.
- [ ] Complete route-by-route authorization and malformed-input tests.
- [ ] Add rate limits to sensitive public endpoints.
- [x] Apply a shared private no-store JSON response helper to authenticated and sensitive API routes; CI run 327 passed lint, types, and production build.

#### 4.2 API keys and outbound webhooks
- [x] API keys are hashed and revealed once.
- [x] Browser roles cannot read stored API-key digests.
- [x] API-key revocation UI is aligned with owner/creator authorization.
- [x] Browser access to webhook signing secrets is restricted.
- [ ] Verify API-key authentication middleware before advertising API keys as usable credentials.
- [ ] Implement outbound webhook delivery, retries, signing, and management UI before claiming webhook delivery is complete.

### 5. Build, CI, and release engineering

- [x] Parent-repository workflow exists for the nested package.
- [x] Local Supabase migration replay is part of CI.
- [x] Database types are generated from the migrated local schema before TypeScript checks.
- [x] CI runs rollback-only functional RLS and privilege checks.
- [x] Node.js 24 is configured for the package workflows.
- [x] Confirmed green lint, TypeScript, and production build in CI runs 316, 318, 321, 324, and 327.
- [x] Committed and verified `package-lock.json`; package workflows use `npm ci`.
- [ ] Resolve GitHub Dependency Review API access; npm audit fallback is configured.
- [ ] Verify clean deployment configuration in a separate repository.
- [ ] Verify the remote Supabase Project Settings → API Exposed schemas excludes `private`; local `config.toml` does not change remote dashboard settings.
- [ ] Resolve all dependency, secret, and CodeQL findings.

## Level 2 — Release gates

| Gate | State | Evidence required |
|---|---|---|
| Schema/migrations | **Passed in CI** | All 24 timestamped migrations replayed cleanly in CI runs 316, 321, 324, and 327 |
| RLS/privileges | **Passed in CI** | Privilege and functional RLS SQL suites passed in CI runs 316, 321, 324, and 327 |
| Owner concurrency | **Passed in CI** | Two-session harness passed at READ COMMITTED and REPEATABLE READ in CI runs 316, 321, 324, and 327 |
| Authentication | Pending | End-to-end auth lifecycle tests pass |
| Invitations | In progress | Existing-member, expiry, mismatch, successful acceptance, and reuse passed in CI run 327; parallel acceptance and delivery retry scenarios remain |
| Billing | In progress | Stripe test-mode scenarios pass |
| API security | In progress | Sensitive JSON caching is disabled; route-level authorization, rate limiting, and abuse tests remain |
| CI/build | **Passed through run 327** | Migration replay, SQL security suite, ESLint, TypeScript, and production build passed on latest verified code commit fe9a8b3 |
| Independent reuse | Pending | Clean extraction, lockfile install, configuration, and startup pass |
| Production certification | **Blocked** | Every required gate above passes |

## Current change stack

- PR #4: baseline Supabase SaaS Auth hardening.
- PR #5: trigger-only function execution guards.
- PR #6: timestamped Supabase CLI migration chain and local configuration.
- PR #7: initial JSX lint corrections.
- PR #8: API-key tenant RLS migration correction.
- PR #11: integrated schema generation, local database checks, and application quality gates.
- PR #12: API-key revocation UI authorization alignment.
- PR #13: isolated Next.js 16 / React 19 framework upgrade.
- PR #14: invitation consistency and owner-removal serialization; its logic has been carried into timestamped migrations 022–023 on PR #11's branch.

All listed changes are draft/unmerged work. No live Supabase database or production deployment has been modified.
