# Production Readiness Gate

Use this gate for each project separately. A repository template is not evidence that a downstream application is production-ready.

| Gate | Minimum evidence | Owner | Status |
|---|---|---|---|
| Scope and architecture | Approved architecture, data flow and risk assessment | Project lead | Not assessed |
| Build and tests | Reproducible build and passing automated tests | Engineering | Not assessed |
| Authentication | Tested sign-in, recovery, session expiry and logout | Engineering | Not assessed |
| Authorization | Server-side permission tests, including object and tenant boundaries | Engineering | Not assessed |
| Data protection | Classification, retention, deletion and access controls | Data owner | Not assessed |
| Database | Reviewed migrations, constraints and recovery plan | Engineering | Not assessed |
| Secrets | Secret manager configured; no secrets in repository or client bundle | Engineering | Not assessed |
| Dependencies | Supported versions and vulnerability review | Engineering | Not assessed |
| Deployment | Isolated development/preview/production boundaries, HTTPS, health checks and rollback | Operations | Not assessed |
| Observability | Redacted structured logs, metrics, tested alerts and named incident owner | Operations | Not assessed |
| Backup and restore | Provider-backed backups and successful isolated restore drill with measured RPO/RTO | Operations | Not assessed |
| Rollback | Previous immutable artifact restored in a drill; database compatibility/recovery path verified separately | Operations | Not assessed |
| Legal and policy | Applicable privacy, consumer, accessibility and sector obligations reviewed | Project owner | Not assessed |

## P4 evidence contract

The reusable P4 baseline is in `ops/p4/operations-contract.json`. It intentionally records all live environments and provider integrations as NOT CONFIGURED, and restore/rollback drills as NOT RUN. Downstream projects must replace these placeholders with provider-specific configuration metadata and restricted evidence references.

Run the structure and safe-default checks with:

```sh
node scripts/p4-operations-check.mjs
node --test scripts/p4-operations-check.test.mjs
```

These checks do not connect to infrastructure and do not count as evidence of a live backup, restore, alert or rollback. `P4_COMPLETE` records completion of P4 operational controls only; final production authorization is a separate P5 decision for an exact release commit/artifact.

## Decision

Do not mark a gate as passed because a configuration file exists. Record the date, reviewer, evidence link and any accepted risk for each completed item.

Production approval should identify:
- exact release commit or artifact;
- environment and deployment time;
- test results and unresolved defects;
- rollback owner and procedure;
- accepted risks and expiry/review date.

Production release requires a successful staging acceptance run, approved data/privacy review, operational owner, tested alerting, tested backup restore, tested rollback and explicit approval for the exact commit/artifact. A passing repository workflow is not production certification.
