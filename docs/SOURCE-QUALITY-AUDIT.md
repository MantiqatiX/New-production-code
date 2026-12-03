# Source Quality and Production Readiness Audit

**Audit date:** 2026-12-03  
**Destination:** `MantiqatiX/New-production-code`  
**Scope:** The three independently pinned external source snapshots under `external-vendor/`.

## Executive result

- **Source acquisition and snapshot integrity: PASS.**
- **Upstream revision freshness at the audit date: PASS.**
- **Repository-level workflow verification: PASS.**
- **Application-level production certification: NOT PASSED.**
- **Mantiqix integration: NONE.** The snapshots remain independent and unchanged.

This document is a concise status index. The detailed evidence and remediation records are maintained in:
- [External Source Completeness & Reuse Audit](SOURCE-COMPLETENESS-AUDIT-2026-12-03.md)
- [External Vendor Build Validation Results](VENDOR-BUILD-VALIDATION-RESULTS-2026-12-03.md)
- [External Source Technical Catalog](EXTERNAL-SOURCE-CATALOG.md)
- [External Source Import Rules](EXTERNAL-SOURCE-IMPORTS.md)

## Verified source inventory

| Source | Upstream | Pinned revision | Copied upstream paths | Declared license |
|---|---|---|---:|---|
| Mercur | [mercurjs/mercur](https://github.com/mercurjs/mercur) | `4d643f4c278fb1f0e9828168a41eb0aa4a5c3987` | 7,313 | MIT for open-source core; Enterprise material has separate licensing |
| Mkdirs | [MkThingsHQ/mkdirs](https://github.com/MkThingsHQ/mkdirs) | `5ba423d494f82135b4177252b238e0a1f148618c` | 422 | Apache-2.0 |
| Supabase SaaS Auth | [Edraid/nextjs-supabase-saas-starter](https://github.com/Edraid/nextjs-supabase-saas-starter) | `f92b8a894d237bc16d839f13b342e89b9a4a6dc7` | 67 | MIT |
| **Total** | **3 separate repositories** | | **7,802** | |

The final vendor workflow log recorded a 223 MB snapshot. All source folders have provenance markers. The final staged Git trees matched the upstream pinned commits by path, mode, object type and blob SHA. No submodule entries or nested upstream Git metadata are used.

The pins matched the upstream default `main` branch tips when checked on 2026-12-03. This is a point-in-time observation, not an automatic update policy.

## Workflow evidence

The initial vendor workflow had earlier failed attempts. The final pre-upgrade verification succeeded, and the vendor workflow was subsequently upgraded from `actions/checkout@v4` to `actions/checkout@v7`.

- [Final pre-upgrade vendor verification run 47032623187](https://github.com/MantiqatiX/New-production-code/actions/runs/47032623187) — successful source copy and exact Git-tree comparison.
- [Post-upgrade vendor verification run 47111744470](https://github.com/MantiqatiX/New-production-code/actions/runs/47111744470) — successful after the checkout action update.

The post-upgrade run and exact source integrity details are documented in the [completeness audit](SOURCE-COMPLETENESS-AUDIT-2026-12-03.md).

## Application-level validation status

The isolated vendor build validation produced expected failures; these must not be hidden behind the successful copy workflow.

| Source | Current evidence | Status |
|---|---|---|
| Mercur | The exact pinned commit has a successful upstream CI run including build/typecheck, lint and integration-test gates. The destination did not independently rebuild the entire monorepo. | Promising upstream evidence; destination environment still unverified |
| Mkdirs | Frozen pnpm install passed. Read-only Biome check reported 93 errors and 3 warnings. Next.js compiled and generated 31/31 pages, but static export failed at `/sitemap.xml` because the dummy Sanity token returned HTTP 401. | Not certified |
| Supabase SaaS Auth | Install completed without a lockfile but with peer warnings. TypeScript and Next.js build type validation failed, including missing generated database types and Next.js route params typing. | Not certified |

Detailed evidence and source-specific remediation are in [VENDOR-BUILD-VALIDATION-RESULTS-2026-12-03.md](VENDOR-BUILD-VALIDATION-RESULTS-2026-12-03.md).

## Confirmed source-level blockers

### Mercur
- Production config must not fall back to `supersecret` for JWT/cookie secrets.
- Configure and verify public file storage URL, PostgreSQL, Redis, CORS, application URLs, Stripe Connect and payout callbacks.
- Remove or disable demo identities before exposing a deployment.
- Run the upstream integration and E2E suites against a controlled staging environment.

### Mkdirs
- Replace dynamically interpolated GROQ query values with parameterized queries.
- Derive Stripe plan and price IDs from a server-side allow-list.
- Verify actual payment state and paid line items before granting paid listing status.
- Add tests for authentication, listing ownership, GROQ parameterization, webhook replay and state transitions.
- Do not run the upstream `lint` script in the preserved source folder because it writes changes.

### Supabase SaaS Auth
- Implement the missing `accept_invitation` database RPC in a versioned migration.
- Reconcile the notification table, trigger and API field mismatch.
- Add a server-side allow-list for Stripe price IDs.
- Check and handle Supabase write errors in webhook processing.
- Generate a reviewed lockfile and generated database types.
- Add RLS, tenant-boundary, invitation, billing and webhook regression tests.
- Review SECURITY DEFINER functions, API-key update restrictions and webhook secret handling.

The source catalog and completeness audit contain the detailed file-level findings. Fixes must be made in separate derived copies or patch directories, never silently inside the preserved `external-vendor/` snapshots.

## Repository governance observations

The repository's branch protection and commit-signature settings should be reviewed separately. The GitHub API inspection at the time of the initial audit reported that `main` was not protected and required status checks were not enabled. Require pull requests and passing integrity/application CI before treating the library as a governed production baseline.

## Required next work

1. Preserve all three original snapshots unchanged.
2. Resolve Mkdirs findings in a separate derived copy; repeat lint, tests and production build with a controlled non-production Sanity project or fixtures.
3. Resolve Supabase starter type/build/database blockers in a separate derived copy; add migrations and automated RLS/webhook tests.
4. Re-run Mercur build, integration and E2E checks in a controlled environment despite the upstream CI pass.
5. Produce machine-readable build/test reports with exact Node/Bun/pnpm versions and lockfile SHAs.
6. Expand the independent source library only after these three sources have clear provenance, license review and validation status.

## Scope limitation

This audit does not certify a live deployment, live database migration, payment transaction, email delivery, backup/restore drill or production security posture. No source was integrated with MantiqatiX or with another vendor source.
