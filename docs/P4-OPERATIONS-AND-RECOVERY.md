# P4 — Operations, Resilience and Disaster Recovery

**Status:** Reusable standard; not proof that a consuming application has passed P4.
**Scope:** Each project and environment independently.
**Safety:** Never run a recovery drill against production data without explicit owner approval and a documented non-destructive plan.

## 1. Environment separation

Maintain distinct development, preview/staging and production environments.

| Control | Development | Preview / Staging | Production |
|---|---|---|---|
| Credentials | Non-production | Dedicated staging credentials | Secret manager only |
| Database | Disposable/local | Separate isolated database | Production database |
| User data | Synthetic | Synthetic or approved anonymized data | Real data |
| External payments/messages | Disabled or sandbox | Sandbox/test endpoints | Live only after approval |
| Deployment | Developer controlled | Branch/PR or release candidate | Approved immutable release |

Acceptance evidence: environment inventory, owners, data classification, separate credentials/data stores, and proof that Preview cannot reach production databases or live payment credentials.

## 2. Secrets management

- Store secrets only in the hosting provider's secret manager or an approved vault.
- Never commit .env files, credentials, private keys, access tokens or database URLs containing passwords.
- Use separate secrets per environment and least-privilege service identities.
- Rotate credentials after suspected exposure, staff departure or provider compromise.
- Redact secrets and personal data from logs, traces, crash reports and support bundles.
- Record secret names, owners and rotation dates; never record secret values in evidence.

Acceptance evidence: secret inventory (names only), access policy, rotation record, repository secret scan and client-bundle scan.

## 3. Backup policy

For every persistent data store, document the owner, data classification, backup mechanism/provider, frequency, retention, encryption, access roles, audit trail, recovery dependencies and any cross-region/offline copy requirement.

Set objectives with the business owner:
- **RPO:** maximum acceptable data loss measured in time.
- **RTO:** maximum acceptable time to restore service.

Do not invent universal RPO/RTO targets. Approve targets per system and data class.

## 4. Restore drill

Run the first drill in a separate, isolated recovery environment using a recent backup.

1. Approve the drill, scope, backup identifier and cleanup plan.
2. Confirm backup completeness and integrity.
3. Provision an isolated target with compatible database/runtime versions.
4. Restore database and required object/file data; obtain keys only through the approved secret manager.
5. Apply documented migrations/recovery steps in the specified order.
6. Run integrity checks: schema, row/sample counts, foreign keys, object references and application smoke tests.
7. Record restore start/end times and the age of recovered data.
8. Verify access controls and ensure no production traffic points to the drill environment.
9. Destroy or securely retain the drill environment according to policy.

Measure actual RPO from the newest recoverable data at a defined simulated incident point. Measure actual RTO from declared recovery start until service and integrity checks pass. If there is no defined incident point, label RPO not measured.

## 5. Monitoring and alerting

Define service liveness/readiness, critical-journey availability and latency, error rate, saturation, database/storage/queue health, backup success and age, authentication abuse, permission-denied spikes, suspicious admin actions, payment/webhook failures and reconciliation lag where applicable.

Every alert needs severity, threshold, owner, delivery route, runbook and escalation path. Test delivery with a harmless synthetic event. Avoid alerts without an actionable response.

## 6. Logs and audit trail

- Use structured logs with UTC timestamps, service/environment, request or trace ID, severity and event name.
- Never log passwords, tokens, full payment credentials, secret values or unnecessary personal data.
- Restrict log access and define retention/deletion.
- Keep security/audit events durable and distinguish them from debug logs.
- Test redaction using synthetic secret patterns.
- Do not claim audit coverage if log ingestion failure is silent.

## 7. Rollback and recovery

Document separate procedures for application rollback to a verified immutable artifact, configuration rollback, database migration recovery, credential rotation/service isolation and full disaster recovery.

A code rollback does not reverse a database migration. Prefer backward-compatible expand/migrate/contract changes. Destructive migrations require a verified backup and explicit recovery plan before execution.

## 8. P4 evidence record

For each environment retain project, environment, release commit/artifact, date (UTC), reviewer, operations owner, backup identifier/timestamp/integrity result/retention, restore target and drill scope, start/end times, measured RPO/RTO, validation results, monitoring and alert test, log-redaction/access review, rollback rehearsal, open defects and accepted risks with owners and expiry dates.

Never store credentials or raw personal data in the evidence record.

## 9. Exit criteria

P4 may be marked PASS only when:
- Preview and production are demonstrably isolated.
- Secrets are managed outside source control and client bundles.
- A restore drill succeeds in an isolated environment.
- Actual RPO/RTO are measured and meet owner-approved targets, or an explicit exception is approved.
- Monitoring and alert delivery are tested.
- Logs are reviewed for sensitive-data leakage.
- Application and database rollback/recovery procedures are rehearsed.
- Evidence is linked to the exact release candidate.

Otherwise mark PARTIAL or BLOCKED. A document, workflow file or backup schedule alone is not a pass.
