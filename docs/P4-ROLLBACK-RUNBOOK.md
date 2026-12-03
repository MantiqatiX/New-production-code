# P4 Rollback and Recovery Runbook

Adapt and test this runbook for the actual hosting platform, database and application. Placeholder instructions are not executable commands.

## Preconditions

- Name the incident commander and rollback operator.
- Identify current and previous immutable release artifacts.
- Confirm target environment and customer impact.
- Freeze unrelated deployments and schema changes.
- Preserve relevant logs, traces and audit events.
- Confirm a recent verified backup and recovery point before data-affecting actions.
- Obtain required approval for production actions.

## Decision path

1. Is the issue limited to application code/configuration, and is the previous artifact compatible with the current schema? If yes, roll back the application and run smoke tests.
2. Did a database migration cause the issue? Prefer a reviewed forward-fix when rollback would lose or corrupt writes. Restore only under the approved recovery plan with explicit data-loss assessment and owner approval.
3. Is credential compromise suspected? Contain access, rotate/revoke affected credentials, review privileged activity, then recover.
4. Is data integrity uncertain? Stop unsafe writes where feasible, preserve evidence and invoke the disaster-recovery owner.

## Application rollback

1. Record incident ID, current release and target release.
2. Verify artifact provenance and compatibility.
3. Deploy the previous immutable artifact to the affected environment.
4. Restore compatible configuration using the secret manager; never copy secret values into tickets.
5. Run health checks and critical user-journey smoke tests.
6. Check error rate, latency and logs.
7. Record result and communicate status.

## Database migration recovery

- Classify the migration: additive, backfill, constraint, rename or destructive.
- Confirm whether writes occurred after migration.
- Check whether the previous application version supports the current schema.
- Prefer expand/contract migrations and forward-fix for irreversible changes.
- If restore is required, identify recovery point, expected data loss, downstream effects and reconciliation plan.
- Never run a destructive down-migration solely because a migration file exists.

## Completion criteria

- Service health restored.
- Critical user journeys pass.
- Data integrity and authorization checks pass.
- No unexpected production writes or duplicate external side effects.
- Monitoring and alerting return to expected state.
- Incident timeline and recovery evidence saved.
- Follow-up actions have owners and due dates.

## Drill record

- Environment:
- Release from/to:
- Incident scenario:
- Operator/approver:
- Start/end time (UTC):
- Application rollback result:
- Database compatibility result:
- Smoke test result:
- Data integrity result:
- Actual recovery time:
- Gaps and corrective actions:
