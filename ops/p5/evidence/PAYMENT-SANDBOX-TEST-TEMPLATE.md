# Payment Sandbox Test Evidence

**Project / service:** NOT RECORDED  
**Environment:** SANDBOX ONLY  
**Provider and API version:** NOT CONFIGURED  
**Adapter revision:** NOT RECORDED  
**Test owner / reviewer:** NOT RECORDED  
**Evidence reference:** NOT RECORDED

Do not record credentials, full card numbers, CVV, bank details, customer personal data or raw unredacted provider responses.

| Scenario | Expected result | Actual result | Evidence reference | Status |
|---|---|---|---|---|
| Successful payment | Server confirms provider success; order transitions once | NOT RUN | — | NOT RUN |
| Declined payment | No paid state or inventory finalization | NOT RUN | — | NOT RUN |
| Provider timeout | Unknown outcome is queried/reconciled; no blind duplicate charge | NOT RUN | — | NOT RUN |
| Duplicate initiation request | Same idempotency key returns same logical result | NOT RUN | — | NOT RUN |
| Same key, different request body | Request rejected | NOT RUN | — | NOT RUN |
| Full refund | Refund is provider-confirmed and posted once | NOT RUN | — | NOT RUN |
| Partial refund | Partial amount and remaining refundable amount reconcile | NOT RUN | — | NOT RUN |
| Currency / amount tampering | Server-side order amount and currency prevail | NOT RUN | — | NOT RUN |
| Unauthorized tenant / order | Access denied; no payment side effect | NOT RUN | — | NOT RUN |

## Approval gate

- [ ] All required scenarios passed in provider sandbox.
- [ ] No live credentials or real money were used.
- [ ] Idempotency and retry behavior were verified.
- [ ] Payment state is derived from trusted server-to-server confirmation.
- [ ] Logs and evidence are redacted.
- [ ] Security and financial owner reviewed results.

**Decision:** BLOCKED UNTIL EVIDENCE IS REVIEWED.
