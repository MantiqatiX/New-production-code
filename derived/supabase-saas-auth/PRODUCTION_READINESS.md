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

### Run 328 — clean package extraction
- [Run 328](https://github.com/MantiqatiX/New-production-code/actions/runs/47193658443), commit `778e4283b186e51e36b0ae40a56d0b11829f912e`.
- The package was extracted into a clean temporary directory, installed using `npm ci`, migrated against a fresh local Supabase database, checked with the SQL suites, linted, type-checked, and production-built.

### Run 329 — initial Stripe event ledger
- [Run 329](https://github.com/MantiqatiX/New-production-code/actions/runs/47194590406), commit `fabd0605f1e93651ab5c609ec41672d2e667eb0f`.
- Both jobs passed for the initial Stripe event-idempotency migration and package extraction. The design was subsequently strengthened with lease fencing and is validated in run 334.

### Run 332 — concurrent duplicate-delivery assertion
- [Run 332](https://github.com/MantiqatiX/New-production-code/actions/runs/47195761574), commit `97e206a9a48d1fc5278f2822aba26a16824bbf64`.
- Both jobs passed after the two-session Stripe claim test was made to ignore PostgreSQL command tags and assert only SQL result rows.

### Run 334 — fenced Stripe leases, billing entitlements, and standalone test
- [Run 334](https://github.com/MantiqatiX/New-production-code/actions/runs/47197417550), commit `fa86d78ec8985c379f56b2ab85d3e817a39d4e76`.
- Both jobs passed. The 25-migration chain replayed; RLS/privilege checks passed; functional SQL tests covered Stripe claim states, failed retries, stale-lease reclamation, and rejection of old lease tokens; the two-session claim test passed.
- ESLint, TypeScript, five billing entitlement unit tests, and production build passed.
- The latest package was extracted into a clean temporary directory; `npm ci`, local Supabase migration replay, SQL privilege/RLS/concurrency checks, unit tests, lint, typecheck, and production build passed from the extracted copy.

#### Run 351 — machine API-key authentication baseline
- [Run 351](https://github.com/MantiqatiX/New-production-code/actions/runs/47199761362), commit `7cdc248a275b294b6c61c17d831c44df1231e0b5`.
- Both jobs passed for the server-side Bearer-key helper, API-key parsing/hash/expiry unit tests, local schema generation, lint, TypeScript, billing tests, production build, and the database privilege/RLS suite. A follow-up database guard change was then added to cover the `last_used_at` trigger interaction.

### Run 352 — API-key usage guard and 26-migration verification
- [Run 352](https://github.com/MantiqatiX/New-production-code/actions/runs/47200712276), commit `94648f2252d9c8caefeb1fc2429fce35cf4a234c`.
- Both jobs passed. All 26 migrations replayed on disposable local Supabase; privilege checks and functional RLS tests passed, including authenticated denial and service-role success for `api_keys.last_used_at`.
- Generated database types, ESLint, TypeScript, billing/API-key unit tests, production build, clean package extraction, `npm ci`, local migration replay, and the extracted copy's SQL/unit/lint/typecheck/build checks passed.

### Run 354 — standalone package unit-test workflow
- [Run 354](https://github.com/MantiqatiX/New-production-code/actions/runs/47202072877), commit `adc54f373a161550be38eb4203de77b14fb419cd`.
- Both jobs passed. The complete 26-migration chain replayed; SQL privilege and functional RLS checks passed; ESLint, TypeScript, unit tests, production build, and clean package extraction/install checks passed.
- The package's own `.github/workflows/ci.yml` now also runs `npm run test:unit`. While the package is nested in this repository, the parent CI executed the unit suite both in the package directory and after extracting it to a clean temporary directory.

## Verification boundary
- CI uses disposable local Supabase containers and placeholder build environment values. It does not verify real OAuth provider settings, confirmation/recovery email delivery, Stripe test-mode checkout/payment flows, remote Supabase dashboard settings, or production secrets.
- The extraction test proves clean-directory reuse and build/database setup; it does not provision a new remote Supabase project or prove a production runtime deployment.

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
- [ ] Verify full application runtime startup against a newly provisioned independent Supabase project.

## Level 1 — Core domains

### 1. Database and tenant security

#### 1.1 Schema and migration chain
- [x] Initial schema and migrations 003–019 statically reviewed.
- [x] Migration 020 removes direct EXECUTE grants from trigger-only functions.
- [x] Migration 021 prevents browser reads of stored API-key digests.
- [x] Migration 022 preserves pending invitations when an existing member tries to accept.
- [x] Migration 023 serializes owner demotion/removal through the parent organization row.
- [x] Migration 024 moves tenant RLS helpers into the non-exposed `private` schema and updates the policies that call them.
- [x] Migration 026 allows only `service_role` to update API-key usage metadata while retaining authenticated revoke-only access.
- [ ] Migration 027 adds durable organization-scoped Stripe Checkout attempts, lease recovery, and stable Stripe idempotency keys; functional and two-session checks are implemented, awaiting CI.
- [ ] Migration 028 adds a service-role-only distributed fixed-window API-key rate limiter; functional and two-session checks are implemented, awaiting CI.
- [x] Supabase CLI timestamp naming is used for the complete migration chain.
- [x] A successful CI run replayed migrations 001–021 before migrations 022–024 were added.
- [x] Replay all 24 timestamped migrations on the verified branch head; CI run 316 completed the local database reset successfully.
- [ ] Verify organization deletion cascades with the owner guard enabled.
- [ ] Validate legacy invitation role constraints after reviewing existing data.

#### 1.2 RLS and privilege regression
- [x] RLS is enabled on core tenant tables, including the Stripe webhook event ledger (service_role only).
- [x] Column-level protections reviewed for profiles, invitations, API keys, notifications, organizations, and webhooks.
- [x] Privilege regression script checks RLS, sensitive columns, RPC grants, trigger-only functions, and that only service_role can access the Stripe event ledger and its functions.
- [x] Functional rollback-only SQL suite covers tenant isolation, profile boundaries, invitation/webhook/API-key secrets, notification acknowledgements, invitation lifecycle, profile trigger and atomic onboarding, API-key usage tracking vs. browser-role denial, Stripe event deduplication/retry/lease fencing, and last-owner protection.
- [x] Two-session owner-removal harness passed at READ COMMITTED and REPEATABLE READ in CI runs 316, 321, 324, and 327.
- [x] Two-session Stripe duplicate-delivery claim test passed in CI runs 332 and 334.
- [x] Re-ran privilege and functional SQL checks against the complete 25-migration chain in CI run 334.
- [x] Replayed all 26 migrations and ran the expanded API-key usage regression checks successfully in CI runs 352–354.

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
- [ ] Verify migration 027 checkout reservation, stale-lease recovery, duplicate-session prevention, and concurrent-request checks in CI; implementation and regression harness are present.
- [ ] Test repeated and concurrent checkout creation.
- [ ] Test monthly/annual plan selection and customer reuse.

#### 3.2 Stripe webhooks
- [x] Signature verification reviewed.
- [x] Subscription/customer tenant association checks reviewed.
- [x] Subscription updates retrieve current Stripe state before persistence.
- [x] Add a service-role-only webhook event ledger, UUID lease fencing, duplicate suppression, failed-event retry, and 15-minute stale-lease recovery; local SQL and concurrent-session checks passed in CI run 334.
- [ ] Test duplicate, delayed, and out-of-order deliveries through Stripe test mode; verify real checkout/payment/subscription event sequences.
- [ ] Verify plan downgrade and grace-period policy for past-due subscriptions.

### 4. API and application security

#### 4.1 API routes
- [x] Invitation, profile, notification, API-key, checkout, portal, auth-trigger, and Stripe webhook routes inspected statically.
- [ ] Complete route-by-route authorization and malformed-input tests.
- [ ] Verify migration 028 distributed API-key rate limiting and concurrent-consumption checks in CI; per-key scopes and IP/edge limits for session-authenticated endpoints remain separate work.
- [x] Apply a shared private no-store JSON response helper to authenticated and sensitive API routes; CI run 327 passed lint, types, and production build.

#### 4.2 API keys and outbound webhooks
- [x] API keys are hashed and revealed once.
- [x] Browser roles cannot read stored API-key digests.
- [x] API-key revocation UI is aligned with owner/creator authorization.
- [x] Browser access to webhook signing secrets is restricted.
- [x] Add a server-only API-key verifier that hashes Bearer credentials, rejects revoked/expired keys, and updates last-used metadata.
- [x] Add `GET /api/v1/whoami` as a reference route protected by the API-key verifier; every future `/api/v1` route must call the helper explicitly.
- [x] Restrict the proxy exception to the exact GET endpoint and test that nested paths and other methods remain protected; CI runs 353–354.
- [ ] Complete route-level authorization, per-key scopes, and abuse tests before exposing broader API resources; add IP/edge rate limits to session-authenticated sensitive endpoints.
- [x] Add migration 026 for service_role-only `last_used_at` updates and functional SQL checks for server usage tracking vs. browser-role denial; verified by CI runs 352–354, including authenticated denial and service-role success.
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

## Latest API-key authentication implementation

- `lib/api-keys/core.ts` strictly parses a single `Authorization: Bearer sk_...` credential and hashes valid generated keys with SHA-256.
- `lib/api-keys/server.ts` uses the server-only service-role client to look up the digest, reject revoked/expired credentials, and conditionally update `last_used_at`. Raw keys and digests are never returned.
- `GET /api/v1/whoami` is the reference machine-authenticated route. The proxy exempts only this route from cookie-session authentication; each additional public API route must invoke `authenticateApiKey()` and implement its own resource authorization.
- Unit tests cover valid/invalid Bearer parsing, stable SHA-256 hashing, expiry/revocation, and public-route policy. Run 351 passed the helper checks; run 352 passed migration 026 and the service-role-vs-authenticated SQL regression assertion; run 353 passed exact-path/method proxy policy tests; run 354 passed clean-extraction unit and build checks. Rate limits, key scopes, broad route authorization, and abuse testing remain open.

## Level 2 — Release gates

| Gate | State | Evidence required |
|---|---|---|
| Schema/migrations | **Passed through 026; pending 027–028** | Run 354 verified 26 migrations; checkout idempotency and API-key rate-limit migrations are implemented but need a fresh complete CI run |
| RLS/privileges | **Passed in CI** | Privilege/functional RLS checks, invitation/onboarding cases, Stripe lease tests, and API-key usage tracking passed in CI run 354 |
| Owner concurrency | **Passed in CI** | Owner-removal concurrency and duplicate Stripe event two-session tests passed in CI run 354 |
| Authentication | Pending | End-to-end auth lifecycle tests pass |
| Invitations | In progress | Existing-member, expiry, mismatch, successful acceptance, and reuse passed in CI run 327; parallel acceptance and delivery retry scenarios remain |
| Billing | In progress | Stripe webhook event idempotency and entitlement tests passed in run 354; durable checkout reservations and concurrency checks are implemented but await fresh CI; real Stripe test-mode lifecycle remains pending |
| API security | In progress | Bearer verification and exact-path policy passed through run 354; distributed per-key rate limiting is implemented in migration 028 but awaits fresh CI; scopes, broader route authorization, abuse tests, and IP/edge limits remain |
| CI/build | **Passed through run 354; newer changes pending** | Run 354 verified 26 migrations, SQL security suites, lint, TypeScript, unit tests, production build, and extracted-package checks on commit adc54f3; migrations 027–028 and their new route/harness changes require a fresh run |
| Independent reuse | **Passed through 026; newer changes pending** | Clean extraction, `npm ci`, 26 migrations, SQL checks, unit tests, lint, typecheck, and build passed in run 354; extraction validation must be rerun with migrations 027–028 |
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


## P0 execution queue — December 3, 2026

### Last verified framework baseline (not the current P0 code)
- Framework-upgrade PR: [#13](https://github.com/MantiqatiX/New-production-code/pull/13).
- [CI run 355](https://github.com/MantiqatiX/New-production-code/actions/runs/47202756953) passed on baseline commit `640d2cd5e6480c87d6bd91d6f4aab10e228f4610`: both database and application quality jobs were green.
- [CI run 357](https://github.com/MantiqatiX/New-production-code/actions/runs/47209208323) also passed, but it verified the documentation-only follow-up at commit `5375d77766177074323856f45297e40dcfae50d8`, before the checkout-concurrency implementation was added.
- Run 355/357 therefore do **not** validate migration 027 or the later Checkout route/tests. Current P0 code changes still need their own successful CI evidence.
- PR #13 remains Draft and unmerged. Green local CI is not production certification.

### P0 — must close before accepting production customers

1. **Remote Supabase runtime and Auth**
   - Pending: provision/use an isolated remote Supabase project; verify exposed schemas exclude `private`; configure production redirect allowlists and OAuth provider credentials; exercise signup, confirmation, password reset, OAuth callback, logout, and session refresh.
   - Evidence required: successful end-to-end test report against the isolated remote project. Local placeholder CI variables are not evidence.

2. **Stripe test-mode lifecycle**
   - Pending: execute real test-mode checkout, customer reuse, monthly/annual plan selection, payment success/failure, renewal, cancellation, duplicate delivery, delayed/out-of-order events, and retry/recovery.
   - Evidence required: Stripe test-mode event/session IDs and verified resulting subscription/organization state. Never use live keys for this gate.

3. **Checkout concurrency and duplicate session prevention**
   - Implemented on this branch in migration 027: a server-only per-organization checkout-attempt ledger serializes reservations, stores the original Stripe request parameters and idempotency key, reclaims stale leases, and reuses a live Checkout Session.
   - Added functional SQL cases for simultaneous claims, stale-lease fencing, same-key recovery, ready-session reuse, plan conflicts, and expired-session replacement, plus a two-session shell harness.
   - **Validation pending:** these tests and the latest application build still need a green full CI run. A real Stripe test-mode checkout remains separately required.

4. **API abuse controls and authorization**
   - Implemented on this branch: a Postgres-backed fixed-window limit of 120 requests per 60 seconds per API key, shared across app instances; requests above the limit receive HTTP 429 with `Retry-After`.
   - Implemented on this branch: immutable least-privilege scopes `identity:read`, `team:read`, `billing:read`, and `api_keys:manage`. Scope selection is validated at key creation; the `whoami` reference endpoint requires `identity:read`; unknown scope metadata fails closed.
   - Added privilege/functional SQL assertions, scope/rate-limit parser unit tests, and two-session concurrency harnesses. CI verification is pending for these newer commits.
   - Still pending: authorization/malformed-input/abuse tests for each future resource route and separate IP/edge limits for session-authenticated sensitive endpoints. The other scope values are reserved until their corresponding endpoints are implemented.
   - The reference endpoint is not evidence that future API routes are protected automatically; every route must explicitly authenticate the key, require its exact scope, and authorize its tenant/resource.

5. **Outbound webhook delivery**
   - Pending feature: tenant-managed endpoint configuration, signing, bounded retries/backoff, delivery records, replay protection, and authorization tests. Do not advertise outbound webhook delivery until implemented and tested.

6. **Release configuration and legal readiness**
   - Pending: production secrets/configuration, remote Supabase settings review, dependency/CodeQL/secret findings, deployment smoke test, and product-specific Terms of Service and Privacy Policy review.

### Execution order
- Run the full CI workflow against the latest branch head and inspect both jobs. Do not treat the earlier runs 355/357 as proof of migration 027–029 or their tests.
- Add IP/edge limits for session-authenticated sensitive endpoints and route-by-route authorization/abuse tests before exposing additional machine API resources.
- Run isolated remote Supabase Auth and Stripe test-mode acceptance tests when the project credentials and test environment are available.
- Finish outbound webhook delivery and production/legal release checks before changing the production-certification state.
- Keep this PR Draft; do not merge or deploy based only on local CI success.



### P0 implementation progress — durable Checkout reservations
- Added migration `20261203002700_checkout_attempt_idempotency.sql` and service-role-only RPCs `claim_checkout_attempt` / `complete_checkout_attempt`.
- Updated `POST /api/billing/create-checkout` to reserve an attempt before calling Stripe and pass the durable idempotency key to Stripe.
- Repeated requests return the same active Checkout URL; simultaneous requests receive HTTP 409 while the first request is creating the Session; requests for a different plan cannot overwrite an active attempt.
- If a request crashes after Stripe created a Session, the lease can be reclaimed after three minutes without changing the idempotency key.
- Unit tests, rollback-only SQL functional checks, SQL privilege assertions, and a two-session concurrency harness have been added. The current branch has no reported status checks for these newer commits yet; validation remains pending.


### P0 implementation progress — distributed API-key rate limiting
- Added migration `20261203002800_api_key_rate_limiting.sql` with a server-only rate counter and atomic `consume_api_key_rate_limit` RPC.
- `authenticateApiKey()` now enforces 120 requests per 60-second window per key, fails closed if the limiter is unavailable, and returns HTTP 429 with `Retry-After` when exhausted.
- `GET /api/v1/whoami` returns safe `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers.
- Added database privilege/window-reset checks, parser unit tests, and a concurrent two-session CI harness. No CI result for these newer commits is recorded yet.
- Per-key scope selection/enforcement is implemented; CI validation is pending. Still pending: route-by-route abuse tests for future API resources and IP/edge limiting for session-authenticated sensitive endpoints.


### P0 implementation progress — API key scopes
- Added migration `20261203002900_api_key_scopes.sql` with allowed scope values: `identity:read`, `team:read`, `billing:read`, and `api_keys:manage`. Existing keys receive `identity:read` only.
- API key creation validates and stores the selected scope set; the dashboard lets owners/admins select scopes and displays the scopes on each key.
- Scope metadata is immutable after creation. The shared API-key helper fails closed on missing/unknown scope data; `GET /api/v1/whoami` requires `identity:read`.
- Added SQL privilege and functional checks plus unit tests for explicit allow/deny behavior. CI validation remains pending for all recent P0 commits.
- The other scope values are reserved for future resources. They do not mean team, billing or API-key management endpoints have been shipped.
