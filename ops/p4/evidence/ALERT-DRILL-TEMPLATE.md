# Alert Delivery Evidence Record

**Default result: NOT RUN. Do not mark VERIFIED without a confirmed alert receipt.**

| Field | Value |
|---|---|
| Drill ID | |
| Project / service | |
| Exact release commit | |
| Environment | Development / Preview / isolated staging |
| Operator / reviewer | |
| Alert provider | |
| Alert rule / identifier | |
| Synthetic signal triggered | |
| Trigger time (UTC) | |
| Expected detection window | |
| Actual alert delivery time (UTC) | |
| Recipient who confirmed receipt | |
| Escalation route tested | |
| Recovery condition applied | |
| Recovery notification / closure time (UTC) | |
| False positive / duplicate behavior | |
| Redacted evidence reference | |
| Defects and follow-up owners | |

## Result

- [ ] PASS — the synthetic signal generated an alert, the named recipient confirmed receipt, escalation was usable and recovery/closure was confirmed.
- [ ] FAIL — the drill ran and one or more acceptance criteria failed.
- [x] NOT RUN — no alert-delivery readiness claim is made.

Do not trigger this drill by breaking production. Do not include secrets or raw personal data.
