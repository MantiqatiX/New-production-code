# Reuse Decision Matrix

This guide selects a starting point for a **new, independent project**. It does not connect, deploy or integrate anything into MantiqatiX. The three `external-vendor/` folders are preserved source references, not pre-certified products.

## 1. Choose the application shape first

| New project need | Start here | Why | Readiness boundary |
|---|---|---|---|
| Simple public website or landing page | `templates/static-site/` | Smallest dependency surface | Add project-specific forms, analytics and deployment controls |
| React single-page application | `templates/react-vite/` | Minimal React/Vite starter | Configure routing, API, authentication and persistence as needed |
| General Next.js web application | `templates/nextjs/` | Clean App Router starting point | Add authentication, database and authorization explicitly |
| Node.js HTTP API | `templates/node-api/` | Health endpoint, tests and basic server structure | Add validation, auth, persistence, rate limits and observability |
| Python API | `templates/python-api/` | FastAPI starter and unit-test structure | Add persistence, auth, background work and production deployment settings |
| Supabase-backed application | `templates/supabase/` | Small, focused SQL/RLS example and setup guidance | Review and test every migration against the real schema |
| Provider-neutral auth design | `templates/auth/` | Auth and authorization guidance without selecting a vendor | Implement the chosen provider and server-side policy checks |
| Webhook consumer | `templates/webhook/` | Signature, replay and idempotency patterns | Configure real provider secrets and integration tests |
| Background processing | `templates/background-worker/` | Retry and idempotency patterns | Select a queue, define delivery semantics and add monitoring |
| Containerized service | `templates/docker/` | Container and runtime hardening guidance | Pin base images and scan the built image |

## 2. When an external source is justified

| Requirement | Reference source | Reuse when | Do not reuse wholesale when |
|---|---|---|---|
| Multi-vendor commerce marketplace | `external-vendor/mercur/` | The product genuinely needs sellers, offers, commissions, payouts, marketplace admin/vendor portals and Medusa-based commerce | The application is a simple catalog, directory, CRM or ordinary single-seller store |
| Directory/listing platform with CMS | `external-vendor/mkdirs/` | The product needs listing submissions, categories/tags/search, Sanity content, accounts and paid/sponsored listing flows | You do not want Sanity/Auth.js/Stripe/Resend dependencies or cannot address the source review findings |
| Multi-tenant SaaS account foundation | `external-vendor/supabase-saas-auth/` | The product needs Supabase Auth, organizations, memberships, invitations, subscription billing and audit-log patterns | You need a proven production auth/billing package without first fixing the invitation and notification defects |

Treat the external sources as **reference implementations** until the project-specific build, security review and tests pass. A green upstream CI run is evidence for that exact upstream commit and environment, not a guarantee for a derived application.

## 3. Keep the three source architectures separate

- **Mercur:** Bun workspace, Medusa services, PostgreSQL, Redis and multiple app/package workspaces. Use Node >=22.22.0 for its API workspace unless upstream resolves the manifest/README engine mismatch.
- **Mkdirs:** Next.js, Sanity, Auth.js, Stripe and Resend. Its `lint` script currently runs `biome check --write .`; do not run that mutating command in the preserved vendor snapshot.
- **Supabase SaaS Auth:** Next.js, Supabase SSR, SQL migrations, Stripe and Resend. The pinned source has no package lockfile and no test script/test-spec paths.

Do not merge their package manifests, lockfiles, auth providers, database migrations, environment variables, payment models or deployment assumptions. If a future project needs more than one capability, extract the required behavior into a separately named adapter and test the adapter at its boundaries.

## 4. Safe reuse workflow

1. Keep the upstream snapshot unchanged under `external-vendor/`.
2. Create a separate derived copy or feature branch for the target project.
3. Record the source repository, pinned commit, license, files reused and modifications.
4. Replace client-controlled authorization, plan/price and tenant decisions with server/database-enforced rules.
5. Add project-specific environment examples; never copy real credentials, test secrets or production data.
6. Install dependencies using the source lockfile. If none exists, generate and review one in the derived project.
7. Run lint, typecheck, build, unit tests, integration tests, browser tests and migration/RLS tests as appropriate.
8. Review licenses, security findings, backups, rollback and operations before deployment.

## 5. Explicit exclusions

- `templates/mantiqatix-core/` is a retained **MantiqatiX-specific reference import**, not a generic starter. It depends on project-specific membership/admin contracts and Supabase Edge Function behavior. Keep it isolated; do not select or integrate it into any new project unless explicitly requested.
- Mercur Enterprise modules/services described by the upstream README are separately licensed and are not implied by the MIT-licensed open-source core snapshot.
- No source in this repository is automatically connected to another source, a live Supabase project, a payment provider or a deployed application.

## 6. Decision rule

Use the smallest generic starter that fits the project. Add an external source only when its domain capabilities materially reduce work, and only after its known blockers are resolved in a separate derived copy. Preserve the original vendor snapshot as the comparison and provenance baseline.
