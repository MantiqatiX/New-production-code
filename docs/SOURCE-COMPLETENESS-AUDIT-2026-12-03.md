# External Source Completeness & Reuse Audit

**Audit date:** 2026-12-03  
**Destination:** `MantiqatiX/New-production-code`  
**Status:** Source acquisition and snapshot integrity **PASS**. Runtime/build certification **NOT PERFORMED**. The three source applications are **not certified for production reuse**.

## 1. Executive result

The three selected public GitHub repositories are present as ordinary committed files under `external-vendor/`. They are not submodules and remain separate from each other and from MantiqatiX.

| Source | Upstream repository | Pinned commit | Upstream paths copied |
|---|---|---|---:|
| Mercur | [mercurjs/mercur](https://github.com/mercurjs/mercur) | `4d643f4c278fb1f0e9828168a41eb0aa4a5c3987` | 7,313 |
| Mkdirs | [MkThingsHQ/mkdirs](https://github.com/MkThingsHQ/mkdirs) | `5ba423d494f82135b4177252b238e0a1f148618c` | 422 |
| Supabase SaaS Auth | [Edraid/nextjs-supabase-saas-starter](https://github.com/Edraid/nextjs-supabase-saas-starter) | `f92b8a894d237bc16d839f13b342e89b9a4a6dc7` | 67 |
| **Total** | **3 independent repositories** | | **7,802** |

The GitHub Actions copy log reported a 223 MB working-tree snapshot. The three source directories also contain one additional `.SOURCE-COMMIT` provenance marker each; those markers are not included in the upstream source-file totals.

## 2. Integrity evidence

### Destination workflow

- Final pre-upgrade verification: [run 47032623187](https://github.com/MantiqatiX/New-production-code/actions/runs/47032623187) — success.
- The run cloned the three exact pinned commits, ran Git LFS pull and checkout, compared the copied path lists with the upstream path lists, force-staged all vendor files, and compared the staged Git tree entries against upstream path, mode, type and blob SHA values.
- The run log explicitly reported 422 Mkdirs paths, 67 Supabase SaaS Auth paths and 7,313 Mercur paths copied.
- It verified that all three `LICENSE` files exist and that no regular source file exceeds GitHub's 100 MB regular-file limit.
- The staged Git tree matched each pinned upstream commit exactly. The workflow then reported that all snapshots were already complete and verified.

### Workflow maintenance

The vendor workflow was the only workflow still using `actions/checkout@v4`; the other repository workflows already use v7. The official [actions/checkout v7.0.1 release](https://github.com/actions/checkout/releases/tag/v7.0.1) was checked. The vendor workflow was updated to `actions/checkout@v7` in commit `487b8368591c625fa46f6d747b425067db36dfe2`.

Post-upgrade verification: [run 47111744470](https://github.com/MantiqatiX/New-production-code/actions/runs/47111744470) — success. Its log again reported all three copied path totals, exact staged Git tree matches, and “All snapshots are already complete and verified.”

### Independent tree inventory

All three destination Git trees were retrieved without truncation. The inventory includes each provenance marker:

| Snapshot | Git blobs including marker | Upstream files excluding marker | Lockfile | Test inventory |
|---|---:|---:|---|---|
| Mercur | 7,314 | 7,313 | `bun.lock` | Unit, integration and E2E suites are present |
| Mkdirs | 423 | 422 | `pnpm-lock.yaml` | No test/spec paths or test script found |
| Supabase SaaS Auth | 68 | 67 | None | No test/spec paths or test script found |

No Git submodule (gitlink) entries were found in these three trees. No `.gitmodules` file exists in the snapshots.

### Upstream pin freshness

At the time of this audit, the latest commit on each upstream repository's default `main` branch was identical to the corresponding pinned SHA listed above. No source refresh is needed. This records equality with the upstream `main` tip on the audit date; it does not mean future upstream changes will be copied automatically.

## 3. Upstream CI evidence

Mercur's pinned commit has a successful upstream CI run: [run 45794211522](https://github.com/mercurjs/mercur/actions/runs/45794211522), on the exact pinned SHA. The run completed successfully and included the build/typecheck gate, lint, four HTTP integration-test shards, the integration aggregate and release job.

The pinned Mkdirs and Supabase SaaS Auth commits returned no GitHub check runs at the time of inspection. This is **no CI evidence**, not a failing result.

None of the three source workspaces was dependency-installed, built, deployed or runtime-tested inside this destination audit. The source directories were kept unchanged. Upstream CI evidence is not a substitute for rebuilding the copied snapshots in a controlled environment.

The destination repository's [Repository checks run 47114198816](https://github.com/MantiqatiX/New-production-code/actions/runs/47114198816) passed on commit `e8b44e09bce104942b2118f2d9b04be0b10b9174`; the Node API starter check completed with **2 tests passed, 0 failed**. The latest [Template validation run 47114148183](https://github.com/MantiqatiX/New-production-code/actions/runs/47114148183) passed after removing the project-specific MantiqatiX helper test from the generic workflow. It used Node `v26.13.1` to match the Node API starter's `.nvmrc` and engine declaration, passed static-site tests (5/5), Node API tests (2/2), Python API tests (2/2), and built both React/Vite and Next.js production starters. The separate MantiqatiX reference helper tests had passed 4/4 in an older run but are now excluded from generic template validation; they are not counted as reusable library tests. CodeQL and OpenSSF Scorecard are enabled and run on repository commits; their current runs are tracked separately and are not substitutes for application-specific tests. These destination checks do not build or certify the three vendor applications.

## 4. Source-specific inventory and blockers

### A. Mercur — multi-vendor marketplace

**License:** MIT for the open-source Mercur core. The upstream README describes a separate Mercur Enterprise suite with separately licensed modules; those modules must not be assumed to be included in or licensed by this snapshot.

**What is included:** Medusa-based API/core, admin and vendor applications, storefront, shared client/types, marketplace modules for sellers, offers, commissions, payouts and reviews, Stripe connector, CLI/templates, integration tests and Playwright E2E paths.

**Runtime constraints:**
- Root package manager: Bun 1.3.8.
- Root manifest says Node >=18, the README says Node >=20, and the API app manifest requires Node >=22.22.0.
- Use Node >=22.22.0 for a combined API workspace until the upstream project resolves the inconsistent minimums.
- PostgreSQL >=13 and Redis are required by the upstream setup guidance.

**Must fix or configure before production:**
1. [`apps/api/medusa-config.ts` (lines 18–19)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mercur/apps/api/medusa-config.ts#L18-L19) defaults `JWT_SECRET` and `COOKIE_SECRET` to `supersecret`. Production must require long, random, separately managed values and fail closed when they are absent.
2. The [local file-provider fallback (line 134)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mercur/apps/api/medusa-config.ts#L134) is `http://localhost:9000/static`. Set and verify the public file backend URL in each deployment.
3. Configure and test the PostgreSQL, Redis, CORS, backend/storefront/vendor URLs, Stripe Connect, payout callbacks and notification integrations for the actual environment.
4. The upstream README advertises a seeded demo seller account with a sample password. Treat all seed/demo identities as local-only; remove or disable them and rotate credentials before exposing any deployed environment.
5. Use the upstream integration/E2E suites and a staging database before production; the upstream CI pass is useful evidence, not a guarantee for a new environment.

### B. Mkdirs — directory/listing website

**License:** Apache-2.0. The upstream license permits use subject to its terms; it does not grant rights to use the Mkdirs name or logo as the identity of a derived product.

**What is included:** Next.js directory application, Sanity CMS/studio and Auth.js integration, listing/category/search pages, account/dashboard flows, Stripe checkout/webhook paths, Resend email, AI provider adapters, Docker/deployment files and a pnpm lockfile.

**Must fix or configure before production:**
1. [`src/data/user.ts` (lines 9 and 27)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mkdirs/src/data/user.ts#L9-L27), [`src/data/account.ts` (lines 8 and 29)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mkdirs/src/data/account.ts#L8-L29) and [`src/data/order.ts` (line 11)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mkdirs/src/data/order.ts#L11) interpolate untrusted values into GROQ query strings. Replace those expressions with parameterized GROQ queries.
2. [`src/actions/create-checkout-session.ts` (arguments and Checkout metadata)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mkdirs/src/actions/create-checkout-session.ts#L23-L117) accepts `priceId` and `pricePlan` as caller-provided arguments and places them in Stripe Checkout metadata. Derive the plan and permitted price ID from a server-side allow-list; verify the actual paid line item before granting paid listing status.
3. [`src/app/api/webhook/route.ts` (event handling and paid-state update)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/mkdirs/src/app/api/webhook/route.ts#L41-L105) verifies the Stripe signature, but the `checkout.session.completed` handler does not inspect `session.payment_status` or independently verify the paid line item before setting the Sanity listing's `paid: true`. It trusts `userId`, `itemId` and `pricePlan` from session metadata. Verify payment state, amount/price and server-derived plan before changing listing state; make order creation atomic/idempotent so concurrent webhook deliveries cannot create duplicate orders.
4. Verify handling for asynchronous payments, out-of-order events and partial failures between Sanity writes, email and Discord notification.
5. The `lint` script runs `biome check --write .`, which modifies files. Do not run it in the preserved vendor snapshot. Run checks on a separate derived copy, and use a read-only lint invocation where appropriate.
6. No test/spec paths or test script were found in this pinned source. Add targeted tests for auth, Sanity adapter behavior, GROQ parameterization, listing ownership, Stripe webhooks and publish-state transitions.

### C. Supabase SaaS Auth — multi-tenant SaaS starter

**License:** MIT.

**What is included:** Next.js App Router starter, Supabase Auth/SSR, organization/member roles, invitation routes, Stripe subscription routes/webhook, Resend emails, notifications, API-key management, audit log, and four SQL migrations.

**Confirmed blockers in the pinned source:**
1. [`app/api/invitations/accept/route.ts` (line 15)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/app/api/invitations/accept/route.ts#L15) calls `supabase.rpc('accept_invitation')`; none of the four committed migrations defines that RPC. Invitation acceptance will fail unless an external function has been provisioned. Add a versioned migration that validates token, expiry, invited email and membership atomically.
2. The notification database and application contracts disagree:
   - [Migration 001 (notification table, lines 67–75)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/supabase/migrations/001_initial_schema.sql#L67-L75) defines `body`, `data` and `read_at`; it does not define `org_id`, `message` or `read`.
   - [Migration 003 (line 38)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/supabase/migrations/003_notifications_triggers.sql#L38) has the member-join trigger insert `org_id` and `message`.
   - The [notifications API (line 18)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/app/api/notifications/route.ts#L18) selects `message` and `read`.
   Reconcile the schema, trigger and API in one versioned migration/code change, then test the full notification path.
3. [`app/api/billing/create-checkout/route.ts` (lines 8–27)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/app/api/billing/create-checkout/route.ts#L8-L27) accepts a client-provided `priceId`. Check the current user's organization role, but do not authorize the price itself. Enforce a server-side allow-list mapping price IDs to plans.
4. The [Stripe webhook (lines 64–103)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/app/api/webhooks/stripe/route.ts#L64-L103) awaits the subscription upsert without checking the returned Supabase error object; the cancellation update also does not inspect its returned error. Check every write and return a retryable non-2xx response on persistence failure.
5. The subscriptions table CHECK constraint permits only `trialing`, `active`, `past_due`, `canceled` and `incomplete`, while the webhook writes Stripe's raw subscription status. Map all relevant Stripe states or deliberately handle unsupported states before persistence.
6. Review the [API-key update policy (lines 89–98)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/supabase/migrations/003_notifications_triggers.sql#L89-L98): the comment says only `revoked_at` may change, but the RLS policy checks row ownership/role and does not restrict the updated columns. Enforce the intended column-level restriction with database privileges or a narrow RPC.
7. Review all `SECURITY DEFINER` functions, ownership, safe search paths, execute grants and RLS behavior under separate owner/admin/member/viewer accounts. In particular, [Migration 001's auth helper functions and signup trigger (lines 107–160)](https://github.com/MantiqatiX/New-production-code/blob/main/external-vendor/supabase-saas-auth/supabase/migrations/001_initial_schema.sql#L107-L160) do not set a fixed safe search path.
8. The `webhooks.secret` column is stored as text with an application-layer encryption comment. Verify that the application encrypts it before storage, that only authorized server code can read it, and that plaintext is never returned to clients.
9. No test/spec paths or test script were found. No package lockfile is committed. Add a lockfile and automated tests for auth/session flows, tenant isolation, RLS, invitations, API-key authorization and billing webhooks before relying on this starter.

## 5. Repository governance observation

The GitHub API currently reports the `main` branch as unprotected. Protect the default branch and require the relevant CI checks before accepting future changes. This does not invalidate the verified source snapshots, but it is a repository-maintenance risk.

## 6. Scope boundary: existing MantiqatiX-specific reference

The repository also contains `templates/mantiqatix-core/`, a separate, pre-existing import of MantiqatiX-specific helpers and contracts. It is **not** one of the three external vendor snapshots and is not a generic, stack-neutral starter: its README identifies dependencies on MantiqatiX membership, platform-admin authorization and specific Supabase Edge Function contracts. It was not copied into, merged with, or used to modify any of the three vendor snapshots. The [templates guide](../templates/README.md) now explicitly marks it as project-specific and excludes it from general-purpose template selection. Its helper test step has also been removed from the generic template-validation workflow. Keep the folder isolated and unchanged unless specifically requested.

## 7. Preservation rules

1. Treat `external-vendor/mercur`, `external-vendor/mkdirs` and `external-vendor/supabase-saas-auth` as immutable source snapshots.
2. Put fixes, adapters, experiments and derived projects in separate directories; do not patch the upstream snapshots in place.
3. Do not combine the three projects' package manifests, lockfiles, environment files, database schemas or runtime services.
4. Preserve each upstream license and notice with any reused code.
5. Never copy real credentials, test secrets, customer records or live production data into derived projects.
6. Update a snapshot only by deliberately selecting a new upstream commit, updating the pin, rerunning the vendor workflow and reviewing the diff.

## 8. Next execution order

1. Protect `main` and retain the successful source-vendor workflow as the snapshot-integrity gate.
2. Create isolated working copies outside `external-vendor/` and run each source's dependency installation and build separately.
3. Repair the blockers listed above in derived copies with migration and regression tests.
4. Record exact commands, runtime versions, CI links and test evidence for each derived source.
5. Only then extract reusable, stack-neutral modules into `templates/` or new documented capability packs.

**Final determination:** All 7,802 upstream source paths are present and verified at their pinned commits. Source copying is complete. Production reuse is not yet certified; the code-level blockers and project-specific runtime tests remain open.
