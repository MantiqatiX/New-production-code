# Runbook — Application Rollback

## Preconditions

- Identify the exact release candidate and previous known-good immutable artifact.
- Confirm the rollback operator and approval path.
- Review migrations and data writes introduced by the candidate.
- Confirm the previous artifact remains compatible with the current database schema.
- Confirm backup and recovery evidence is current.

## Procedure

1. Declare the release incident and record the UTC start time.
2. Stop or pause further rollout and unsafe background jobs if required.
3. Restore the previous immutable application artifact using the hosting platform's supported procedure.
4. Do not run a destructive database down-migration automatically.
5. If the current schema/data is incompatible, stop and use the reviewed forward-fix or verified restore plan after explicit data-loss review.
6. Run health checks, authentication checks and critical read/write workflows using approved test accounts.
7. Inspect error rates, latency and dependency health.
8. Record completion time, artifact IDs, database state, smoke-test evidence and any data discrepancies.

## Success criteria

The previous artifact is serving traffic, critical workflows pass, monitoring is healthy and no unreviewed data rollback occurred. If any condition fails, keep the incident open and escalate.
