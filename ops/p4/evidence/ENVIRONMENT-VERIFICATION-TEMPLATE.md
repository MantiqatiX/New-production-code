# Environment Separation Verification Record

**Default result: NOT VERIFIED. Do not record secrets or live customer data.**

| Field | Development | Preview | Production |
|---|---|---|---|
| Environment owner | | | |
| Canonical origin | | | |
| Runtime / host | | | |
| Data store identity (non-secret identifier) | | | |
| Data boundary / project or account ID | | | |
| Secret-manager environment scope | | | |
| Authentication callback/origin allowlist verified | | | |
| Storage bucket / container identity | | | |
| Payment/email provider mode | Test / disabled | Sandbox / controlled | Live only after separate approval |
| Debug mode disabled | N/A | | |
| HTTPS/TLS verified | | | |
| Evidence reference | | | |
| Verification date (UTC) | | | |
| Reviewer | | | |
| Result | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED |

## Isolation checks

- [ ] Each environment has its own credentials and secret scope.
- [ ] Preview does not point to production databases, storage buckets or live payment/email credentials.
- [ ] Development uses synthetic data or approved masked data.
- [ ] Production access is least-privilege and audited.
- [ ] No environment silently falls back to production configuration.
- [ ] Callback URLs and allowed origins are environment-specific.
- [ ] Evidence confirms the target data boundaries are distinct.

## Decision

- [ ] PASS — every environment has a verified origin, isolated data boundary, secret scope and evidence reference.
- [ ] FAIL — checks ran and an isolation requirement failed.
- [x] NOT VERIFIED — evidence is incomplete.

Do not record secret values, database connection strings or personal data in this record. Reference restricted evidence by safe identifier only.
