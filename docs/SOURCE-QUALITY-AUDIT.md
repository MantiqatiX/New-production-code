# Source Quality and Production Readiness Audit

**Audit date:** 2026-12-03  
**Audited destination:** `MantiqatiX/New-production-code`  
**Audited branch:** `main`  
**Audited commit:** `1308ba9f14d237b696daf663839e3787d87e5801`

## Executive result

The three upstream source snapshots are present as ordinary committed files, not Git submodules. The latest successful vendor workflow run is [47032623187](https://github.com/MantiqatiX/New-production-code/actions/runs/47032623187).

That run completed the following steps successfully:

1. Checkout destination repository.
2. Install and prepare Git LFS.
3. Download the three pinned public source repositories.
4. Compare copied paths against each upstream commit.
5. Compare staged Git paths, modes, object types, and blob SHAs against each upstream Git tree.
6. Confirm required LICENSE files and reject regular files larger than 100 MB.
7. Confirm the snapshots were already committed and unchanged.

The workflow log reported:
- Mkdirs: 422 upstream paths copied.
- Supabase SaaS Auth: 67 upstream paths copied.
- Mercur: 7,313 upstream paths copied.
- Total source snapshot size: 223 MB.
- Each staged Git tree exactly matched its pinned upstream commit.

The pins also matched the current upstream `main` commit SHAs when checked on 2026-12-03:
- Mkdirs: `5ba423d494f82135b4177252b238e0a1f148618c`
- Supabase SaaS Auth: `f92b8a894d237bc16d839f13b342e89b9a4a6dc7`
- Mercur: `4d643f4c278fb1f0e9828168a41eb0aa4a5c3987`

## Workflow history and reliability

Several earlier vendor workflow attempts failed before the final successful run. Inspected failure evidence included:
- A Bash syntax error in an earlier workflow revision.
- A checkout/fetch failure where Git could not read a username for the destination repository.
- Other earlier unsuccessful attempts in the run history.

The latest successful run uses the corrected workflow and completed its copy and Git-tree verification steps. Historical failures do not invalidate the final verified snapshot, but they should remain visible as workflow history rather than being described as an uninterrupted success.

## License inventory

| Snapshot | Upstream repository | Declared license |
|---|---|---|
| Mercur | https://github.com/mercurjs/mercur | MIT for the open-source core; review the upstream Enterprise distinction before redistributing any Enterprise material |
| Mkdirs | https://github.com/MkThingsHQ/mkdirs | Apache-2.0 |
| Supabase SaaS Auth | https://github.com/Edraid/nextjs-supabase-saas-starter | MIT |

Keep each original LICENSE and NOTICE file with its source. The license label alone is not a substitute for reviewing all notices, trademarks, bundled assets, and third-party dependency licenses before redistribution.

## Application-level readiness

Snapshot integrity is **PASS**. Runtime/build/test certification is **NOT RUN**. Do not describe any of these source projects as production-ready solely because their files were copied correctly.

| Source | What is present | Important verification still required |
|---|---|---|
| Mercur | Bun/Turborepo monorepo, Medusa backend, marketplace core, admin/vendor apps, Next.js storefront, Stripe Connect connector, integration and E2E test suites | Install from its pinned lockfile; build each workspace; run unit, HTTP integration, and E2E suites; verify PostgreSQL/Redis setup; test payment/payout webhooks and seller/commission permissions |
| Mkdirs | Next.js directory/listing application, Auth.js, Sanity, Stripe, Resend, AI-provider adapters, deployment configuration | Install from its pinned lockfile; build and lint; add tests because the pinned manifest does not declare a test script; review dynamically constructed GROQ queries and Stripe plan/price trust boundaries recorded in the source catalog |
| Supabase SaaS Auth | Next.js App Router starter, Supabase Auth/SSR, SQL migrations, multi-tenant organizations/RLS, invitations, Stripe, Resend, notifications and API keys | Generate and commit a lockfile; build and typecheck; add automated auth/tenancy/RLS/webhook tests; resolve the missing invitation-acceptance RPC and notifications schema/API mismatch recorded in the source catalog |

## Security and configuration rules

- Never commit real `.env` files, service-role keys, Stripe secrets, OAuth secrets, webhook secrets, or production data.
- Use each source's `.env.example` only as a variable-name reference; create environment-specific secrets outside Git.
- Keep Supabase service-role credentials server-side only. They bypass RLS.
- Validate Stripe price IDs and subscription state on the server; verify webhook signatures and check every database write result.
- Review all RLS policies and SECURITY DEFINER functions against separate tenant roles.
- Do not treat demo credentials, seeded demo users, or sample data as production credentials or data.
- Review Mercur's open-source/Enterprise boundary and every dependency's license before redistribution.
- Do not merge source code or dependencies across the three projects. Derived adapters or experiments belong in separate directories with explicit provenance.

## Repository controls observed

At the time of audit, the GitHub API reported that `main` was not protected and required status checks were not enabled. The latest inspected commit was reported as unsigned. These are repository-governance observations, not evidence of source corruption.

Recommended controls before production reuse:
1. Protect `main` and require pull requests.
2. Require successful integrity and application-specific CI checks before merge.
3. Require signed commits if that is part of the maintainer's policy.
4. Keep vendor source updates pin-based and review them as explicit upgrades.
5. Store secrets only in GitHub Actions secrets or the deployment platform's secret manager.

## Next audit sequence

1. Build a dependency and runtime matrix for each independent source.
2. Run isolated install/build/test workflows per source; do not install all three as one combined workspace.
3. Generate machine-readable test reports and record exact tool/runtime versions.
4. Resolve source-catalog security blockers in derived patches, never by silently modifying the preserved upstream snapshots.
5. Add provenance and license checks to CI.
6. Only after these checks, classify reusable components and prepare clean, independently documented templates.

## Scope limitation

This audit was performed against repository metadata, committed source files, workflow history, manifests, READMEs, environment examples, and existing source-catalog review notes. It did **not** execute package installation, application builds, live database migrations, browser tests, payment transactions, or production deployments. No external project was merged into MantiqatiX.
