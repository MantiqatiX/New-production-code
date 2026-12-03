# P4 — Operations, Observability and Disaster Recovery

**Scope:** The reusable foundation in this repository. This phase does not connect to or operate any downstream project, cloud account, database, storage bucket or production environment.

## Objective

Give each downstream project an operational contract and repeatable runbooks for environment separation, secret handling, backup/restore, monitoring, incidents and rollback. A valid contract is not proof that a provider has been configured or that a recovery drill has succeeded.

## P4 gates

| Gate | Required evidence | Current reusable-baseline state |
|---|---|---|
| Environment separation | Separate development, preview and production data boundaries, URLs and credentials; staging when used | NOT CONFIGURED |
| Secret management | Secret manager/provider, environment-scoped access, rotation owner and no committed/client-side secrets | NOT CONFIGURED |
| Backup | Provider-specific automated backup for each required data store, encryption, deletion protection, retention and job alerts | NOT CONFIGURED |
| Restore | Successful restore into an isolated non-production environment, integrity checks and measured RPO/RTO | NOT RUN |
| Observability | Structured redacted logs, metrics, health checks, trace/correlation IDs, tested alerts and named owner | NOT CONFIGURED |
| Incident response | Named incident owner, severity model, on-call/escalation route, evidence preservation, documented containment/recovery runbook and tabletop drill | NOT CONFIGURED / NOT RUN |
| Rollback | Previous immutable application artifact restored and critical smoke checks passed; database path verified separately | NOT RUN |

## Environment model

Use independent credentials and data boundaries for development, preview and production. Add a staging environment where the release process requires it. Preview deployments must not silently inherit production database URLs, payment credentials, email credentials or storage keys.

For each environment, record its origin, data boundary, secret scope, owner and evidence reference in `ops/p4/operations-contract.json`. Do not record credentials or connection strings in that file.

Production must not be marked verified until the lower environments are isolated, its TLS origin and data boundary are documented, and the project owner has reviewed the evidence.

## Secret management

- Store runtime secrets only in the chosen hosting platform's secret manager or an approved external secret manager.
- Scope each secret to the minimum environment, service and permission set.
- Never put secrets in source control, issue comments, build artifacts, browser bundles, logs or test fixtures.
- Keep a rotation procedure and identify who can perform emergency revocation.
- Rotate credentials after exposure; do not merely delete the exposed file or commit.
- Back up configuration metadata, not raw secret values. Re-provision secrets from the secret manager during recovery.

## Backup and restore

The downstream project must select a provider-specific adapter. Cover the database and object/file storage when used; also preserve deployment configuration and migration history. Keep encryption keys and secret values outside ordinary application backups, with a documented recovery path in the relevant key/secret manager.

At minimum, define:
- backup frequency and retention;
- encryption in transit and at rest;
- deletion protection or immutable retention where supported;
- restricted backup-reader and restore permissions;
- monitoring of backup success, age and failures;
- a restore drill schedule and evidence location.

RPO is the maximum tolerable data-loss interval. Measure actual RPO from the incident time to the timestamp of the newest successfully restored data. RTO is the maximum tolerable recovery duration. Measure actual RTO from incident declaration to the point at which the restored service passes its agreed health and critical-workflow checks.

A restore drill passes only when it restores a known backup into an isolated non-production target, verifies schema and data integrity, verifies application access and critical workflows, and records measured RPO/RTO. All recorded drill timestamps must be valid ISO-8601 UTC values ending in `Z` (for example, `2026-12-04T10:00:00.000Z`); local offsets and invalid calendar dates are rejected by the P4 evidence validator. A successful backup job or a file existing in storage is not a restore test.

Use `ops/p4/evidence/RESTORE-DRILL-TEMPLATE.md` for each rehearsal and follow `ops/p4/runbooks/BACKUP-AND-RESTORE.md`.

## Observability and alerting

Adopt structured logs with UTC timestamps, service, environment, severity and request/correlation ID. Redact credentials, session tokens, payment data and unnecessary personal information before logs leave the process.

Monitor service availability, error rate, latency, saturation and dependency failures. Add queue, job, database and business metrics where relevant. Set thresholds based on the downstream service's impact and SLO; this reusable template intentionally does not invent universal alert thresholds.

Every actionable alert must have a named owner, escalation path and runbook. Test alert delivery and recovery notification in a non-production environment; record the received alert, recipient, synthetic signal and recovery confirmation in `ops/p4/evidence/ALERT-DRILL-TEMPLATE.md`. See `ops/p4/runbooks/OBSERVABILITY.md`.

## Incident response

Use the incident runbook to detect, triage, contain, preserve evidence, recover, communicate and complete an after-action review. Restrict access to incident evidence. Never paste secrets, raw personal data or exploitable incident details into public artifacts.

## Rollback

Deploy immutable, identifiable artifacts and retain the previous known-good release. Prefer backward-compatible database migrations. A code rollback does not reverse a destructive migration or restore deleted data. Database recovery must use a reviewed forward-fix or a verified restore plan, with explicit data-loss analysis.

Record the release commit/artifact, previous artifact, migration state, operator, timestamps, smoke results and evidence URL in `ops/p4/evidence/ROLLBACK-DRILL-TEMPLATE.md`.

## Automated contract check

Run:

```sh
node scripts/p4-operations-check.mjs
node --test scripts/p4-operations-check.test.mjs
```

The checker validates the shape and safe defaults of the reusable operations contract. It does **not** connect to cloud providers, inspect secret-manager settings, run backups, perform restores, test alert delivery or certify production.

The GitHub Actions workflow `.github/workflows/p4-operations-validation.yml` runs this static contract check and its tests. A passing workflow proves only that the baseline contract is structurally valid.

## Exit criteria

P4 can be marked `P4_COMPLETE` for a downstream project only when:
1. development, preview and production boundaries are independently configured and evidenced;
2. all runtime secrets are provided by the platform/secret manager, with a rotation owner;
3. provider-specific backups are running and monitored;
4. at least one isolated restore drill has passed and measured RPO/RTO meet approved targets;
5. monitoring and alert delivery are tested with named owners and an alert-delivery evidence record;
6. incident ownership, escalation and a tabletop exercise are evidenced;
7. rollback runbooks are project-specific and a rollback drill has passed;
8. evidence is attached to the exact release candidate and reviewed by the responsible owner.

**Reusable-baseline decision:** P4 is implemented as reusable guidance, templates and static contract validation. Live operations, incident response and recovery remain **NOT CONFIGURED / NOT VERIFIED** until adopted and tested by a downstream project. `P4_COMPLETE` means the operational controls have evidence; it is not approval to publish or cut over production. Production release approval belongs to P5 and must identify the exact release artifact and approver.
