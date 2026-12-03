# P4 Restore Drill — Evidence Record

Copy this file per project and per drill. Do not include credentials, tokens, connection strings or raw personal data.

## Approval and scope

- Project:
- Environment:
- Drill ID:
- Approved by:
- Operations owner:
- Reviewer:
- Date/time (UTC):
- Simulated incident:
- In-scope data stores/object stores:
- Excluded systems:
- Production access controls:

## Backup under test

- Provider/mechanism:
- Backup identifier (non-secret):
- Backup creation time (UTC):
- Backup age at drill start:
- Integrity verification:
- Retention policy:
- Required encryption key available through approved vault: Yes / No

## Restore execution

| Step | Start (UTC) | End (UTC) | Result | Evidence |
|---|---|---|---|---|
| Isolated target provisioned | | | | |
| Database restored | | | | |
| Object/file data restored | | | | |
| Migrations/recovery steps applied | | | | |
| Integrity checks | | | | |
| Application smoke tests | | | | |
| Access-control checks | | | | |
| Isolation/cleanup verified | | | | |

## Recovery objectives

- Owner-approved RPO target:
- Measured RPO:
- Owner-approved RTO target:
- Measured RTO:
- RPO met: Yes / No / Not measured
- RTO met: Yes / No

Do not claim an RPO measurement without a defined simulated incident point and the newest recoverable data timestamp.

## Validation

- Schema/version compatibility:
- Critical record integrity:
- Referential integrity:
- File/object references:
- Authentication and authorization:
- Critical user journeys:
- Background jobs/queues:
- External integrations safely isolated:
- Sensitive data in logs: None / Found (details in restricted tracker)

## Result and actions

- Overall result: PASS / PARTIAL / FAIL
- Defects:
- Corrective action owner and due date:
- Accepted risk, approver and expiry:
- Evidence links:
- Reviewer sign-off:
- Next drill due:

**Backup job success is not proof of recoverability.** The restored application and data must pass the checks above in an isolated environment.
