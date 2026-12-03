# Template Inventory and Verification Gaps

**Audit date:** 2026-12-03  
**Repository:** `MantiqatiX/New-production-code`  
**Scope:** Generic templates under `templates/`. The project-specific `templates/mantiqatix-core/` reference is called out separately and is not classified as a generic starter.

## 1. Template classification

### Runnable application starters

| Folder | What is actually present | Verification evidence | Remaining gaps |
|---|---|---|---|
| `static-site/` | HTML/CSS/JavaScript static site example under `site/`, with Node smoke tests | Template validation run 47113327682 passed 5/5 static checks | Still needs real browser, responsive and assistive-technology testing |
| `react-vite/` | React entry point, package manifest, Vite config, environment example and UI source | Production Vite build passed in Template validation run 47114148183 | No committed lockfile or app-specific automated test suite identified |
| `nextjs/` | Next App Router page/layout, package manifest, Next config and environment example | Production Next.js build passed in Template validation run 47114148183 | No committed lockfile or app-specific automated test suite identified |
| `node-api/` | HTTP server, liveness and illustrative readiness/status routes, package manifest, env example, Node 26 version file and Dockerfile | `npm run check` and `npm test` pass; 2 Node tests passed. CI now reads the Node version from `.nvmrc` to honor the package engine. | No committed lockfile; readiness is a placeholder without dependency checks; expand tests for auth, validation, rate limits, persistence and operational shutdown |
| `python-api/` | FastAPI app, requirements, pyproject, env example and unit tests | Python 3.12 dependency install and two unit tests cover liveness and root metadata in run 47114148183 | `requirements.txt` is not a complete hash-pinned dependency lock; add API-level and production configuration tests |

### Capability guidance (not complete runnable modules)

| Folder | Current contents | What it does not provide |
|---|---|---|
| `supabase/` | Setup guidance, env example, illustrative RLS-protected profiles migration, test-only Auth compatibility bootstrap and disposable PostgreSQL RLS contract | No real Supabase CLI/Auth/JWT integration, tenant model, Storage policy pack, generated types or deployment automation |
| `auth/` | Provider-backed server-side Bearer-session guard, fail-closed resource authorization and negative/positive tests | Still requires a real identity-provider verifier, login/recovery/MFA lifecycle, session revocation, cookie/CSRF policy and database permission adapter |
| `webhook/` | Runnable HMAC-signed webhook handler with raw-body signature checks, replay window, body limit, event-store claim contract and tests | No provider-specific signing adapter or durable event-store/queue implementation; production processing must be idempotent |
| `background-worker/` | Runnable worker loop with concurrency, bounded exponential retries, dead-letter handoff, fail-stop queue error behavior and graceful shutdown tests | No durable queue/lease adapter, persistence schema, job scheduler or deployed monitoring |
| `docker/` | Container-hardening guidance; the Node API starter includes a non-root Dockerfile, CI runtime smoke check, Trivy HIGH/CRITICAL image scan and CycloneDX SBOM artifact | Exact-head scan/SBOM execution, image provenance/attestation and production deployment proof remain open |

These folders are useful engineering guidance, but must not be described as complete systems or production-ready implementations.

## 2. Verification results

### Template validation

[GitHub Actions run 47114148183](https://github.com/MantiqatiX/New-production-code/actions/runs/47114148183) completed successfully:

- Static-site smoke tests: PASS, 5/5.
- React/Vite production build: PASS.
- Next.js production build: PASS.
- Node API check and tests: PASS, 2/2 (run 47114148183 used Node v26.13.1 from the starter `.nvmrc`).
- Python API dependency installation and unit tests: PASS, 2 tests.

The four MantiqatiX helper tests passed in a historical, separate workflow step but are now excluded from generic template validation; the latest generic run 47114148183 contains no project-specific MantiqatiX job. They do not certify the generic templates or transform that folder into a general-purpose starter.

[Repository checks run 47112939825](https://github.com/MantiqatiX/New-production-code/actions/runs/47112939825) also passed on the later repository documentation commit.

### P3 capability test update — 2026-12-04

Local isolated validation on Node.js 22.16.0 passed:
- Authentication guard: **6/6** tests.
- Webhook handler: **5/5** tests.
- Background worker: **5/5** tests.
- Static site: **9/9** tests.
- Node API: **2/2** tests.
- Python API: **2/2** tests using the runner's already-installed FastAPI/Uvicorn packages; this is not an install-from-lock verification.

These are local source tests, not the exact-head GitHub Actions result. The Node API template declares Node.js 26, and the locked install, Docker, disposable PostgreSQL, dependency audit and CodeQL checks must be read from CI before those gates can be marked passed.

### What remains not verified or incomplete

- Provider-specific authentication configuration, account lifecycle, session revocation and MFA.
- Durable webhook event persistence/atomic claims and real provider signature fixtures.
- Durable worker queue adapter, leases, scheduling, dead-letter monitoring and production replay controls.
- Full browser, responsive, keyboard and assistive-technology checks.
- Docker image vulnerability scan, SBOM and provenance.
- Staging deployment, production secrets, monitoring, alert delivery, backup/restore drill and rollback.
- Real Supabase Auth/JWT behavior and tenant-level RLS integration; the disposable PostgreSQL contract covers only the illustrative profiles migration.

A passing source-level example test does not prove its external provider or production adapter is configured.

## 3. Dependency reproducibility gaps

At this audit, the runnable React/Vite and Next.js starter directories did not have committed lockfiles; the Node API starter also had no lockfile. The Python `requirements.txt` is a requirements file, not a fully hash-pinned lock.

The existing validation workflow uses `npm install` for React/Vite and Next.js. That can resolve newer compatible dependency versions on later runs. Before using these starters as production foundations:

1. Generate a package lockfile in each derived project and use `npm ci` in CI.
2. Pin and review Python dependencies; use hashes or a generated lock tool where appropriate.
3. Keep the dependency lockfile with the generated project, not only in this template repository.
4. Run dependency review, vulnerability scans and builds against the exact locked tree.

Do not create lockfiles by hand or copy one project's lockfile into another starter.

## 4. Project-specific reference boundary

`templates/mantiqatix-core/` is a separate MantiqatiX-specific reference import with project-bound membership/admin contracts and Supabase Edge Function code. It is not a generic capability pack or an external-vendor snapshot. Keep it isolated and unchanged unless explicitly requested. It must not be selected as the starting point for unrelated future projects.

## 5. Prioritized completion work

1. Connect the auth guard to one explicitly selected, maintained identity provider and test signup/login/recovery/logout/MFA/session revocation in a disposable provider environment.
2. Implement a durable Supabase/PostgreSQL event-store adapter for webhook claims and a durable queue/lease adapter for workers; test concurrency, retries, abandoned leases and dead-letter replay.
3. Extend the current profiles-only PostgreSQL policy contract to real Supabase CLI/Auth/JWT and tenant/branch isolation tests.
4. Add real browser tests for the static site and React/Next.js starters, including mobile viewport and keyboard-only journeys.
5. Add container vulnerability scanning, SBOM/provenance and a controlled staging deployment with health, rollback and recovery evidence.
6. Keep examples stack-scoped and isolated; do not merge them with vendor snapshots or MantiqatiX-specific project code.

## 6. Decision

The repository currently has **five runnable starter examples** (static site, React/Vite, Next.js, Node API and Python API) plus **five capability guidance areas** (Supabase, auth, webhook, background worker and Docker). This is a useful reusable baseline, but the capability guides are not complete implementations and none of the starters alone is a certified production system.
