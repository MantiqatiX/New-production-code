# Restore Drill Evidence Record

**Default result: NOT RUN. Do not mark PASS without all evidence.**

| Field | Value |
|---|---|
| Drill ID | |
| Project / service | |
| Exact release commit | |
| Environment | Isolated non-production |
| Operator / reviewer | |
| Start time (UTC) | |
| Backup provider and backup reference | |
| Backup timestamp (UTC) | |
| Restored target identifier (non-secret) | |
| Restore completion time (UTC) | |
| Measured RPO (minutes) | |
| Approved RPO target (minutes) | |
| Measured RTO (minutes) | |
| Approved RTO target (minutes) | |
| Schema / migration checks | NOT RUN |
| Data integrity / record checks | NOT RUN |
| Object/file integrity checks | NOT RUN / NOT APPLICABLE |
| Application health and critical workflows | NOT RUN |
| Secret re-provisioning verified | NOT RUN |
| Redacted evidence reference | |
| Defects and follow-up owners | |

## Result

- [ ] PASS — isolated restore, integrity and critical workflow checks passed; measured RPO/RTO meet approved targets.
- [ ] FAIL — drill ran and one or more acceptance criteria failed.
- [x] NOT RUN — no operational claim is made.

Do not include passwords, connection strings, raw personal data, payment data or backup contents in this record.
