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
| Deployment | Staging verification, HTTPS, health checks and rollback | Operations | Not assessed |
| Observability | Actionable logs, metrics, alerts and incident owner | Operations | Not assessed |
| Backup and restore | Successful restore drill with recorded evidence | Operations | Not assessed |
| Legal and policy | Applicable privacy, consumer, accessibility and sector obligations reviewed | Project owner | Not assessed |

## Decision

Do not mark a gate as passed because a configuration file exists. Record the date, reviewer, evidence link and any accepted risk for each completed item.

Production approval should identify:
- exact release commit or artifact;
- environment and deployment time;
- test results and unresolved defects;
- rollback owner and procedure;
- accepted risks and expiry/review date.
