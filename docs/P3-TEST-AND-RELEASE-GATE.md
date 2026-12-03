# P3 — Test, Release and Operational Verification

**Scope:** The independent reusable foundation in this repository. This phase does not connect to, modify, deploy, or certify MantiqatiX. It also does not merge the preserved vendor snapshots with one another.

## Purpose

P3 establishes repeatable evidence that a reusable starter can be built, tested, packaged, deployed to a non-production environment, observed, recovered and released safely. A green repository workflow is necessary but is not sufficient to certify a downstream application.

## Release gates

| Gate | Required evidence | Current evidence | Status |
|---|---|---|---|
| Repository integrity | Required baseline files, clean diff, provenance and license checks | Existing baseline CI; vendor snapshot verification documented | Partial |
| Runnable starter tests | Static-site, Node API and Python API automated tests | Completed P3 template run 47210966144: static site 9/9, Node API 2/2 and Python API 2/2 passed. These tests ran before the lockfile-enforced workflow was added; latest locked-install verification is pending | Partial — historical tests passed, current locked-install run pending |
| Frontend production builds | React/Vite and Next.js production builds | Completed P3 template run 47210966144 passed React/Vite and Next.js production builds using npm install. The lockfiles have since been generated and committed; npm ci builds are configured but current locked-run evidence is pending | Partial |
| Capability integration | Executable auth, RLS, webhook, worker and storage integration tests | Added a provider-backed server-side auth guard, signed/idempotent webhook handler, bounded-retry worker runner and unit/contract tests. A disposable PostgreSQL RLS contract covers the illustrative profiles migration. Provider-specific Auth, durable event-store/queue adapters, real Supabase Auth/JWT and Storage remain unimplemented | Partial; exact-head CI and durable/provider integration pending |
| Security verification | Dependency review, static analysis, secret scan, least-privilege workflow permissions and threat-model review | CodeQL, Dependency Review and Scorecard workflows exist. Run 47209309194 returned HTTP 403 before reviewing the diff; exact cause remains unconfirmed. The fallback now audits changed npm lockfiles and Python requirements locks. The current P3 candidate workflow also runs npm audit and pip-audit, but its current run is pending. | Partial |
| Browser and accessibility | Browser smoke tests, responsive layouts, keyboard navigation, semantic checks and accessibility audit | Static-site Node smoke tests only | Not verified |
| Container verification | Docker build, non-root runtime, image scan, SBOM and runtime smoke test | Docker build/runtime smoke checks, fixed HIGH/CRITICAL vulnerability scanning with Trivy, CycloneDX SBOM generation and 30-day artifact retention are configured. Exact-head execution has not yet produced a result | NOT VERIFIED until image scan, runtime smoke and SBOM upload pass |
| Deployment verification | Staging deployment, HTTPS, health checks, environment separation and deployment record | No staging deployment evidence for the generic starters | Not verified |
| Observability | Structured logs, service metrics, actionable alerts and named incident owner | Guidance exists; no running monitored environment | Not verified |
| Backup and recovery | Backup policy, successful restore drill, RPO/RTO measurement and evidence | Documentation guidance only | Not verified |
| Rollback | Tested rollback to a known-good artifact and database-compatible recovery path | Release guidance exists; no executed rollback drill | Not verified |
| Release governance | Reviewed PR, passing required checks, pinned artifact/commit, release notes and owner approval | PR workflow and templates exist; branch protection still requires repository configuration review | Partial |

## Required test layers

### 1. Unit tests
- Pure business rules and validation boundaries.
- Error handling and serialization.
- Date, currency, identifier and pagination edge cases where relevant.
- Deterministic tests with no external credentials.

### 2. Contract and API tests
- Request/response schemas and backward compatibility.
- Authentication required/optional route behavior.
- Authorization by role, tenant and resource ownership.
- Input validation, rate limiting and safe error responses.
- Idempotency for retryable write operations.

### 3. Database and isolation tests
- Migration applies from an empty database and from the previous supported version.
- Constraints, indexes and transaction boundaries behave as expected.
- RLS denies anonymous and cross-tenant access by default.
- Positive access tests prove intended owner/member/admin behavior.
- Rollback or forward-recovery procedure is documented and exercised.
- Tests run against a disposable database, never a production database.

### 4. Workflow and integration tests
- Authentication lifecycle: sign-up/invitation where applicable, sign-in, session refresh, recovery and logout.
- Webhooks: signature verification, duplicate delivery, replay rejection, out-of-order events and retry handling.
- Workers: retry budget, dead-letter path, concurrency and graceful shutdown.
- Notifications: provider failure, retry and duplicate suppression.
- Payments: test-mode provider callbacks, reconciliation and failure states; no live charges in CI.

### 5. UI and accessibility tests
- Main user journeys on supported browsers and viewport sizes.
- Keyboard-only navigation, visible focus and accessible names.
- Form labels, validation messages, contrast and reduced-motion behavior.
- Empty, loading, error, offline and permission-denied states.

### 6. Operational tests
- Liveness and readiness behavior under dependency failure.
- Secret/configuration validation at startup.
- Structured logs without credentials or sensitive payloads.
- Alert delivery and incident ownership.
- Backup restore, rollback and recovery timing.

## Evidence format

Every test or operational drill recorded as passed must include:

- unique test or drill ID;
- exact commit SHA and environment;
- command or procedure;
- expected and actual result;
- timestamp and runner/tool versions;
- log or artifact URL;
- reviewer and any linked defect.

A workflow file existing is not evidence that it ran. A successful build is not evidence that integration, security, recovery or production operations passed.

## Release decision

A release candidate may be marked **Ready for controlled staging** only when all applicable build, unit, contract, permission and migration tests pass, and no unresolved critical/high security defect remains.

A production release requires, in addition, a successful staging acceptance run, approved data/privacy review, operational owner, alerting, tested backup restore, tested rollback and an explicit release approval for the exact commit/artifact.

Use these outcomes only:

- **PASS** — evidence exists and meets the gate.
- **FAIL** — a test ran and did not meet the gate.
- **NOT VERIFIED** — evidence is absent or stale.
- **NOT APPLICABLE** — documented reason and reviewer approval.

Do not convert NOT VERIFIED into PASS.

## P3 execution backlog

1. Four lockfiles are now generated and committed (three npm lockfiles and one hash-pinned Python requirements lock). Template CI is configured for `npm ci` and `pip install --require-hashes`; current-candidate proof remains pending.
2. Add browser-level smoke and accessibility checks for the static-site and frontend starters.
3. The generic Supabase profiles migration now has a disposable PostgreSQL RLS contract in both template-validation and P3 workflows. Verify the CI job passes; extend it later to actual Supabase CLI/Auth integration where a disposable Supabase stack is available.
4. Provider-neutral auth guard, webhook handler and worker runner examples plus positive/negative tests are now present. Remaining work is provider-specific Auth lifecycle/MFA/session revocation and durable event-store/queue adapters with concurrency/lease integration tests.
5. Docker build, non-root runtime and health smoke checks are configured. Trivy HIGH/CRITICAL OS and library vulnerability scanning (including unfixed findings) and CycloneDX SBOM artifact upload are now configured; all remain NOT VERIFIED until exact-head CI passes.
6. Add staging deployment smoke tests and environment-specific configuration validation.
7. Add a documented backup/restore and rollback drill template with evidence capture.
8. Enable the repository Dependency Graph in Settings → Security & analysis → Advanced Security, rerun Dependency Review, and configure protected-branch required checks and release approval.
9. Re-run all workflows on the candidate commit and attach exact run URLs to the release record.

## Current P3 conclusion — 2026-12-03

P3 is **in progress, not complete**. Existing evidence supports the baseline starter checks and selected production builds, while real Supabase Auth/JWT and tenant RLS integration, durable webhook/worker adapters, full browser/accessibility, container scanning/SBOM, staging, monitoring, restore and rollback evidence remain incomplete or unverified. The Dependency Review API returned 403 Forbidden in run 47209309194; a conditional package-manager audit fallback is now in the workflow, but the repository-wide dependency gate remains partial until dependency-changing PRs demonstrate the fallback or GitHub Dependency Graph access is restored. The repository is a reusable foundation, not a production-certified application.

## P3 continuation evidence — 2026-12-03

- Initial P3 PR baseline validation: PASS — [run 47209309211](https://github.com/MantiqatiX/New-production-code/actions/runs/47209309211).
- Initial P3 PR dependency review: FAIL before dependency diff evaluation — [run 47209309194](https://github.com/MantiqatiX/New-production-code/actions/runs/47209309194). The job log records HTTP 403 from the dependency-review API. The action's documented handling for HTTP 403 directs repository administrators to enable Dependency Graph; see [GitHub's repository security settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository).
- The dependency review gate remains blocking. It has not been converted to a warning or suppressed.
- Static-site checks were expanded to verify heading hierarchy, link names/destinations, aria-labelledby references and image alt attributes. These are source-level checks, not a substitute for real browser and assistive-technology testing; a successful current-commit workflow run is still required.
- Lockfile generation is being performed in GitHub Actions rather than hand-authoring dependency resolution output. Generated lock files must be committed and then used by CI in locked-install mode before this gate can be marked passed.


## P3 security fallback note — 2026-12-03

The dependency-review job returned HTTP 403 before evaluating the PR dependency diff. GitHub's action documentation describes enabling Dependency Graph for this API, while its current guidance also notes that HTTP 403 can arise from rate limits or insufficient permissions. Treat the exact cause as unresolved until the repository settings and token/rate-limit context are verified. The workflow's fallback audits any changed JavaScript lockfile-backed directory with `npm audit`, and changed Python lockfiles with `pip-audit --require-hashes`; it verifies the Python lock is current against `requirements.txt` with `pip-compile --check`. This fallback is supplemental and does not establish GitHub Dependency Review as operational.

## P3 execution evidence update — 2026-12-03

- [Completed template run 47210966144](https://github.com/MantiqatiX/New-production-code/actions/runs/47210966144): static-site tests **9/9**, Node API **2/2**, Python API **2/2**, React/Vite production build **PASS**, Next.js production build **PASS**. At that point the workflow still used `npm install` and the Python constraints file; it does not certify the later lockfile-enforced install path.
- [Lockfile generation run 47210950796](https://github.com/MantiqatiX/New-production-code/actions/runs/47210950796): **PASS**. Three npm lockfiles and one hash-pinned Python requirements lock were committed to the P3 branch.
- A new candidate-validation workflow now includes `npm ci`, npm audit, hash-verified Python installation, pip-audit, Python tests and Docker image/runtime checks. The current validation attempt is [run 47212884926](https://github.com/MantiqatiX/New-production-code/actions/runs/47212884926) and is still queued; do not mark those checks as passed until it finishes.
- One attempt to start the expanded workflow failed before a job was created because of a malformed YAML command scalar. The syntax has been corrected and the new attempt is pending.

## Generic Supabase RLS contract added — 2026-12-03

- Added `templates/supabase/tests/bootstrap_postgres.sql`, a test-only PostgreSQL compatibility harness for `auth.users` and `auth.uid()`; it is not a replacement for Supabase Auth.
- Added `templates/supabase/tests/profiles_rls.contract.sql` to test owner-only visibility and update, reject cross-user insert, deny cross-user update effects, reject authenticated delete and deny anonymous read.
- Added a disposable PostgreSQL 16 job to `template-validation.yml`. No production Supabase credentials or live database are used.
- Added executable, provider-neutral capability examples and CI tests: auth guard (6 cases), webhook handler (5 cases), worker runner (5 cases). Their local Node.js 22.16.0 test runs passed; the candidate GitHub Actions run remains the authoritative CI gate and must complete on the exact head.
- Status: **NOT VERIFIED** until the corresponding PostgreSQL GitHub Actions job completes successfully. Even a pass proves PostgreSQL policy behavior for this sample migration only; it does not certify Supabase Auth, Storage, tenant membership design or live deployment.
