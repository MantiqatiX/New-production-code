# Webhook Security Test Evidence

**Project / provider:** NOT CONFIGURED  
**Endpoint / environment:** SANDBOX ONLY  
**Implementation revision:** NOT RECORDED  
**Test owner / reviewer:** NOT RECORDED  
**Evidence reference:** NOT RECORDED

Never attach signing secrets, raw production payloads, personal data or payment details.

| Scenario | Expected result | Actual result | Evidence reference | Status |
|---|---|---|---|---|
| Valid signature | Event accepted and durably stored | NOT RUN | — | NOT RUN |
| Invalid signature | Rejected without business side effect | NOT RUN | — | NOT RUN |
| Modified raw body | Signature verification fails | NOT RUN | — | NOT RUN |
| Expired timestamp | Rejected according to provider replay window | NOT RUN | — | NOT RUN |
| Duplicate provider event ID | One logical processing result only | NOT RUN | — | NOT RUN |
| Out-of-order events | State machine prevents invalid regression | NOT RUN | — | NOT RUN |
| Transient processing failure | Bounded retry; event remains recoverable | NOT RUN | — | NOT RUN |
| Permanent processing failure | Dead-letter record and operator alert | NOT RUN | — | NOT RUN |
| Cross-tenant reference | No cross-tenant data mutation | NOT RUN | — | NOT RUN |
| Provider secret rotation | Old key revoked; accepted key set is controlled | NOT RUN | — | NOT RUN |

## Approval gate

- [ ] Signature is checked against exact raw request bytes before parsing.
- [ ] Timestamp/replay controls are active.
- [ ] Event inbox is durable before acknowledgement.
- [ ] Processing is idempotent and bounded.
- [ ] Retry and dead-letter paths are monitored.
- [ ] Tenant isolation and audit trail are verified.

**Decision:** BLOCKED UNTIL EVIDENCE IS REVIEWED.
