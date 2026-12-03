# P5 Commerce Operations Pack

This folder defines the reusable capability contract and evidence templates for downstream commerce systems.

- `commerce-contract.json` — safe-default status contract. Live payment processing is disabled.
- `evidence/PAYMENT-SANDBOX-TEST-TEMPLATE.md` — provider sandbox scenario evidence.
- `evidence/WEBHOOK-SECURITY-TEST-TEMPLATE.md` — signature, replay, deduplication and retry evidence.
- `evidence/SETTLEMENT-RECONCILIATION-TEMPLATE.md` — provider-to-ledger reconciliation evidence.

Store completed evidence in an access-controlled project location. Commit only sanitized evidence references and summaries. Never commit API keys, access tokens, PAN/CVV, bank account details, customer personal data, raw provider payloads or production exports.

The commerce reference pack also includes pure domain helpers and payment/refund boundary validators under `templates/commerce/`. Their unit tests run in the P5 workflow. They do not persist money movement, call a provider or replace database transactions, RLS, idempotency constraints and reconciliation.A blank template is not evidence of a passed test. A green static contract check is not evidence of payment readiness.
