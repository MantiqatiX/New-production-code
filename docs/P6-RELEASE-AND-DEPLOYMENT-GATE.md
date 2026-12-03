# P6 — Release Verification and Controlled Deployment

## Purpose and boundary

P6 verifies that one immutable application artifact is safe to release. It is not a claim that a reusable template, a successful unit-test run, or this repository alone is production-ready. The gate must be completed in the target MantiqatiX application and its real staging environment.

This phase is deliberately evidence-driven. Every result must identify the exact commit, artifact digest, owner, UTC verification time, and durable evidence URL. Missing, stale, partial, or non-matching evidence is a blocker.

## Required gates

| Gate | Minimum acceptance evidence |
|---|---|
| Build | Clean production build from the exact release commit; artifact digest recorded |
| TypeScript | Full strict type-check with zero errors |
| Lint | Project lint/security rules complete with zero untriaged errors |
| Unit tests | All required unit tests pass; failures and skipped tests explained |
| Integration tests | API, database, RPC, Edge Function, auth and tenant-boundary tests pass against isolated staging |
| Browser E2E | Critical user journeys pass in supported desktop browsers |
| Mobile | Android/mobile viewport and installed-wrapper smoke tests pass on supported target devices |
| Accessibility | Automated scan plus keyboard and screen-reader checks; critical/serious findings resolved |
| Performance | Core Web Vitals and agreed load/soak thresholds meet the target SLO; report includes test profile |
| Security review | Dependency, secret, static analysis, RLS/authorization and exposed-endpoint findings triaged; no unresolved critical/high issue |
| Backup/restore | A restore drill from a recent backup completes in an isolated target and integrity checks pass |
| Rollback drill | Previous immutable artifact can be restored and health-checked; rollback owner and duration recorded |
| Staging smoke | Auth, directory/search, catalog, merchant workflows, order/payment sandbox and admin journeys verified in staging |

## Evidence contract

The machine-readable record lives at `ops/p6/release-contract.json`. It starts in `NOT_CONFIGURED` and must remain blocked until all gates are independently evidenced.

Run the validator with Node.js:

```sh
node scripts/p6-release-check.mjs
node --test scripts/p6-release-check.test.mjs
```

CI must pass the contract against `GITHUB_SHA`, not a moving branch name. Evidence links must be HTTPS and accessible to the authorized reviewers. Do not put credentials, personal data, payment data, or raw production exports in evidence.

## Deployment sequence

1. Freeze the candidate commit and build once; record the immutable artifact digest.
2. Complete all gates against that exact commit and artifact.
3. Deploy only to staging; run smoke checks and observe agreed health/latency/error thresholds.
4. Record staging deployment identity, health-check URL, monitoring evidence and rollback reference.
5. Obtain a separate, named production approver and change record. Production approval is not inferred from P6 CI.
6. Execute production deployment through the organization's protected deployment environment with required human approval, least-privilege credentials, backup confirmation and rollback operator present.
7. Verify post-deployment health and critical business flows; record deployed commit, digest, timestamp and monitoring window.

## Hard stops

- No production deployment from this validation workflow.
- No production database migration, live payment, settlement, or destructive data operation as part of this reusable P6 gate.
- No bypass for skipped, stale, failing, or unowned evidence.
- A passing validator is evidence that the record is complete and internally consistent; it does not independently prove the truth of attached test reports or a live restore drill.
- If P3/P4/P5 are stacked, unmerged, or have unresolved base divergence, P6 may be developed and validated as a contract but cannot certify an integrated release until the stack is reconciled and CI passes on the final integration commit.

## Current state

**NOT CONFIGURED — RELEASE BLOCKED.** This repository has no authority to claim a MantiqatiX production release. Target-project staging credentials, test environment, device matrix, SLO thresholds, backup/restore evidence and a named production approver must be supplied by the actual deployment environment before this gate can pass.
