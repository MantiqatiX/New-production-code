# P5 — Commerce, Payments and Financial Integrity

**Scope:** Reusable, provider-neutral commerce foundations. P5 does not connect to a live payment provider, create a merchant account, process money, alter a database, or integrate with MantiqatiX.

## Objective

Provide implementation contracts and release gates for orders, inventory, accounting, commissions, wallets, payment adapters, settlements and webhooks. A structurally valid template is not evidence that any financial workflow is operational or compliant.

## Domain boundaries

| Domain | Required invariant | Baseline |
|---|---|---|
| Orders | Explicit state machine; tenant and actor authorization on every transition; idempotent command handling | NOT IMPLEMENTED |
| Inventory | Quantity changes recorded as an append-only movement ledger; reservations have expiry/release rules; no negative stock unless explicitly approved | NOT IMPLEMENTED |
| Accounting | Immutable, balanced double-entry journal; corrections use reversing entries; never update posted entries in place | NOT IMPLEMENTED |
| Commissions | Versioned rules; deterministic calculation; snapshot rule/version and basis on each earned commission | NOT IMPLEMENTED |
| Wallets | Append-only credit/debit ledger; available balance derived from posted entries and holds; no client-supplied balance | NOT IMPLEMENTED |
| Payments | Provider adapter boundary; server-side amount/currency/order validation; no raw card data in application storage or logs | NOT CONFIGURED |
| Settlements | Reconcile provider transactions, fees, refunds, chargebacks and payouts against internal records | NOT IMPLEMENTED |
| Webhooks | Verify provider signature against raw request bytes; timestamp/replay protection; durable inbox; idempotent processing | NOT CONFIGURED |

## Mandatory design rules

1. **Money:** Represent amounts as integer minor units (for example, piastres/cents) and always store an ISO 4217 currency code. Never use binary floating point for money.
2. **Authority:** Calculate price, tax, discount, commission, wallet balance and payable amount on trusted server-side code. Ignore client-supplied totals and role claims.
3. **Tenant isolation:** Every business record and every read/write path must enforce tenant scope in the database. Application filters are not a substitute for database authorization.
4. **Atomicity:** Order state, inventory reservation/movement and accounting effects must commit atomically where they share a database. Use a transactional outbox for external side effects.
5. **Idempotency:** Mutating commands and payment initiation require a tenant-scoped idempotency key with a persisted request fingerprint and replay-safe result. Reusing a key with a different payload must fail.
6. **Ledger integrity:** Posted journal entries must balance per currency. Posted financial and inventory ledger rows are immutable; corrections are compensating entries.
7. **Payment boundary:** Keep PAN/CVV and other sensitive authentication data out of the application. Use provider-hosted checkout/tokenization. Do not claim PCI compliance from this template.
8. **Webhook boundary:** Verify signatures before parsing business meaning; persist the verified event before acknowledging; deduplicate by provider and event ID; process asynchronously with bounded retries and a dead-letter path.
9. **Reconciliation:** Compare provider settlement reports with internal payment/refund/fee records. Differences remain visible and unresolved until investigated; never auto-adjust the ledger to force a match.
10. **Auditability:** Record actor/service identity, tenant, correlation ID, event time, entity reference and before/after state where appropriate. Redact secrets and personal/payment data.

## Order and payment lifecycle

Use explicit, guarded transitions. A recommended order lifecycle is:

`DRAFT → PENDING_PAYMENT → PAID → FULFILLING → FULFILLED`

Alternative terminal or exception states include `CANCELLED`, `PAYMENT_FAILED`, `REFUND_PENDING`, `PARTIALLY_REFUNDED` and `REFUNDED`. Define allowed transitions and authorization per project; never permit arbitrary status assignment from a browser.

Payment provider states must be mapped to internal states through a reviewed adapter. A browser redirect or client callback is not proof of payment. Confirm payment using a verified server-to-server provider response or authenticated webhook, then apply the result idempotently.

## Executable domain boundary helpers

`templates/commerce/domain.mjs` provides pure, deterministic reference functions for the order state machine, inventory reservation arithmetic, balanced double-entry journal validation, reversal-line generation, versioned commission calculation and wallet available-balance derivation.

`templates/commerce/validation.mjs` validates server-side payment/refund inputs and normalized provider responses, including safe integer minor units, an explicit supported-currency allowlist, allowed HTTPS origins, idempotency-key shape and refund ceilings.

Run the executable contract tests:

```bash
node --test templates/commerce/tests/*.test.mjs
```

These functions are not a persistence layer. They do not perform atomic order/inventory/accounting transactions, enforce tenant RLS or actor authorization, provide unique idempotency constraints, persist posted ledgers, coordinate concurrent reservations or reconcile provider settlements. Those must be implemented and integration-tested against the downstream database and provider before any financial capability is marked VERIFIED.

## Provider adapter contract

Implement the interface in `templates/commerce/adapters/payment-provider.ts`. Provider-specific credentials belong only in the server-side secret manager and must be scoped per environment. The example deliberately contains no Paymob endpoint, credentials, signing algorithm or live integration. A Paymob adapter must be implemented and verified against the provider's current official documentation before use.

## P5 contract and validation

The baseline contract is `ops/p5/commerce-contract.json`. Its defaults intentionally disable live payments and keep all financial capabilities NOT_CONFIGURED / NOT_IMPLEMENTED. Use the evidence templates in `ops/p5/evidence/` for sandbox payment scenarios, webhook security and settlement reconciliation; blank templates are not passed evidence.

Run:

```sh
node scripts/p5-commerce-check.mjs
node --test scripts/p5-commerce-check.test.mjs
```

The P5 workflow also runs `templates/commerce/tests/*.test.mjs` against the provider-neutral runtime boundary validators. They reject fractional/unsafe money amounts, non-allowlisted return/checkout URLs, weak idempotency keys, refund amounts above trusted captured balances, and mismatched provider/order/amount responses. The currency helper requires an explicit supported-currency allowlist and validates the three-letter uppercase format; the allowlist must match the project's approved currencies.

These checks validate local contract shape and server-side input boundaries only. They do not test a database, RLS, accounting engine, payment provider, webhook signature, settlement, PCI scope, or production environment.

## Exit criteria for a downstream project

P5 may be considered complete only after the project has:
- implemented and tested tenant-scoped order commands and guarded state transitions;
- demonstrated inventory reservation, release, concurrent stock protection and reconciliation;
- demonstrated balanced double-entry posting, immutable entries and compensating corrections;
- verified deterministic, versioned commission calculations and wallet ledger invariants;
- completed provider sandbox tests for success, decline, timeout, duplicate request, refund and partial refund;
- verified webhook signature, replay rejection, deduplication, retry and dead-letter handling;
- reconciled sandbox settlement reports, fees and refunds to internal records;
- completed authorization, abuse, failure-mode and audit-log tests;
- documented financial operations, support escalation and recovery procedures;
- obtained required legal, tax, payment-provider and security reviews for the target jurisdiction.

**Reusable-baseline decision:** P5 supplies reusable contracts, interfaces and static validation. All live commerce capabilities remain **NOT CONFIGURED / NOT VERIFIED** until implemented and tested by a downstream project.
