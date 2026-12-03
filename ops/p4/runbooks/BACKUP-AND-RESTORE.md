# Runbook — Backup and Restore

## Before operating

Fill in the provider, data-store inventory, operator, escalation contact, retention, target RPO/RTO and evidence location in the project operations contract. Confirm that the restore target is isolated and cannot write to production.

## Backup verification

1. Confirm the scheduled job ran for each in-scope store.
2. Confirm the backup is encrypted in transit and at rest.
3. Confirm the backup timestamp, size, retention expiry and deletion-protection state.
4. Confirm the backup is readable by the restore role without granting ordinary application access.
5. Confirm success/failure/age alerts reach the named operator.
6. Record the backup reference and provider job ID; do not copy credentials into the evidence record.

## Restore drill

1. Open a change/maintenance record and identify the backup reference.
2. Create an isolated restore target with separate credentials and network access.
3. Restore database, object/file storage and required configuration metadata in documented dependency order.
4. Re-provision secrets from the approved secret manager; never restore raw secret values from an application backup.
5. Run schema, migration, referential-integrity, record-count/checksum and file-access checks appropriate to the system.
6. Run application health checks and critical read/write workflows using synthetic test records.
7. Calculate measured RPO and RTO and compare them with the approved targets.
8. Destroy temporary credentials and the isolated environment according to policy.
9. Attach redacted logs and provider evidence to the restricted evidence store; complete the restore-drill template.

## Stop conditions

Stop and escalate if the backup is corrupt, the target is not isolated, encryption cannot be confirmed, unexpected production access is present, integrity checks fail or measured recovery objectives exceed approved limits. Do not overwrite production while debugging a restore failure.
