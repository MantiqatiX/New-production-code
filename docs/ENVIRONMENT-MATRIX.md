# Environment Matrix

Use distinct environments to reduce accidental exposure and production changes.

| Control | Development | Staging | Production |
|---|---|---|---|
| Data | Synthetic/test data | Synthetic or approved masked data | Live authorized data |
| Credentials | Separate low-privilege values | Separate staging values | Production-only secrets |
| Access | Developers | Approved testers/operators | Least-privilege operators |
| Debugging | Detailed local diagnostics | Restricted diagnostics | Debug mode off |
| External payments/email | Sandboxed/test mode | Sandbox or controlled test recipients | Live only after approval |
| Deployment | Frequent | Release candidate | Approved immutable release |
| Backups | As needed | As needed | Defined schedule and restore tests |

## Rules

- Never reuse production secrets in development or staging.
- Never use real customer data in lower environments unless explicitly approved and protected.
- Restrict production write access and audit privileged activity.
- Keep authentication callback URLs and allowed origins environment-specific.
- Make environment selection explicit; avoid silently falling back to production.
- Document who may access each environment and how access is removed.
