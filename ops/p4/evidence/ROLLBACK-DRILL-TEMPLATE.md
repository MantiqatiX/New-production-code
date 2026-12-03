# Rollback Drill Evidence Record

**Default result: NOT RUN. Do not mark PASS without all evidence.**

| Field | Value |
|---|---|
| Drill ID | |
| Project / service | |
| Exact release commit / artifact | |
| Previous known-good artifact | |
| Environment | Isolated non-production |
| Operator / reviewer | |
| Start time (UTC) | |
| Rollback completion time (UTC) | |
| Database migration compatibility review | NOT RUN |
| Previous artifact serving traffic | NOT RUN |
| Health checks | NOT RUN |
| Authentication / authorization smoke checks | NOT RUN |
| Critical workflow smoke checks | NOT RUN |
| Logs / metrics reviewed | NOT RUN |
| Data discrepancy review | NOT RUN |
| Redacted evidence reference | |
| Defects and follow-up owners | |

## Result

- [ ] PASS — previous artifact restored, database compatibility confirmed and all required smoke checks passed.
- [ ] FAIL — drill ran and one or more acceptance criteria failed.
- [x] NOT RUN — no operational claim is made.

A code rollback does not undo a destructive database migration or recover deleted records. Record the separate database recovery decision.
