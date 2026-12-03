# Backup and Restore Plan

A backup is useful only when it can be restored and verified.

## Define the requirement

For every critical data store, record:
- business owner and technical owner;
- backup scope and exclusions;
- retention and encryption requirements;
- recovery point objective (RPO);
- recovery time objective (RTO);
- storage region and access controls;
- restore procedure and escalation contact.

## Minimum controls

- Encrypt backups in transit and at rest.
- Keep backup access separate from ordinary application credentials.
- Protect against accidental deletion and ransomware where supported.
- Monitor backup job success and failures.
- Document database, object storage, configuration and key recovery dependencies.
- Apply retention and deletion rules consistently.

## Restore drill

1. Select a recent backup and an isolated restore environment.
2. Restore using documented procedures.
3. Verify record counts, constraints, application access and data integrity.
4. Measure elapsed recovery time and data loss against RTO/RPO.
5. Record issues, evidence, owner and remediation date.

Never claim backups are verified until a restore has succeeded.
