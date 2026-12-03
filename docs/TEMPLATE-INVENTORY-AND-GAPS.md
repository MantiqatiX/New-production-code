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
| `supabase/` | Setup guidance, env example and one illustrative RLS-protected profiles migration | No complete Auth implementation, tenant model, Storage policy pack, generated types, test harness or deployment automation |
| `auth/` | Provider-neutral checklist for authentication, authorization and operations | No login UI, provider SDK setup, session implementation or executable tests |
| `webhook/` | Guidance for signature verification, idempotency, replay protection and retries | No provider-specific endpoint, event table, queue or test fixture |
| `background-worker/` | Operational design checklist for retries, idempotency, concurrency and monitoring | No runnable worker, queue adapter, persistence schema or tests |
| `docker/` | Container-hardening guidance | Not a complete Dockerfile or container build/test workflow |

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

### What has not been verified

- Real static-site browser, responsive, link-navigation and assistive-technology checks; the Node smoke tests are not a full accessibility audit.
- Real authentication provider configuration or account recovery.
- Supabase Auth, RLS, Storage, multi-tenant isolation or migration rollback against a live or disposable Supabase database.
- Webhook signature/replay/idempotency behavior in executable code.
- Background queue delivery, retry and dead-letter behavior.
- Docker image build, vulnerability scan, SBOM or runtime hardening.
- Production deployment, monitoring, backup/restore drill or rollback.

A passing starter build is not evidence that downstream project operations are ready.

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

1. Add a generic, executable authentication example with server-validated sessions, logout and tests; keep provider choice explicit.
2. Add a runnable Supabase adapter example with safe SSR clients, server-only admin client, migrations, RLS tests and disposable-database integration checks.
3. Add executable provider-neutral webhook and worker examples with idempotency persistence, retries and tests.
4. Add lockfile generation and `npm ci` to JS starter workflows.
5. Add static-site accessibility/link verification and Docker image build/security checks.
6. Keep all new examples stack-scoped and isolated; do not merge them with Mercur, Mkdirs or the Supabase SaaS Auth snapshot.

## 6. Decision

The repository currently has **five runnable starter examples** (static site, React/Vite, Next.js, Node API and Python API) plus **five capability guidance areas** (Supabase, auth, webhook, background worker and Docker). This is a useful reusable baseline, but the capability guides are not complete implementations and none of the starters alone is a certified production system.
