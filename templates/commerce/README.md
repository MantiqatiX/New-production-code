# Commerce Template

This is a provider-neutral reference pack, not a running commerce application.

## Contents

- `adapters/payment-provider.ts` — server-side adapter interface for payment initiation, lookup and refunds.
- `../../ops/p5/commerce-contract.json` — safe-default capability and release-gate contract.
- `../../docs/P5-COMMERCE-FOUNDATION.md` — domain invariants, security rules and downstream exit criteria.

## Adoption sequence

1. Select the target database and define tenant-scoped schema and RLS policies.
2. Implement order state transitions and idempotent command handling.
3. Implement inventory movements and reservations.
4. Implement immutable double-entry accounting and commission/wallet ledgers.
5. Select a payment provider and implement its adapter using current official documentation.
6. Add verified webhooks, durable inbox/outbox, retries and settlement reconciliation.
7. Run sandbox, concurrency, authorization, failure-mode and audit tests.
8. Keep live processing disabled until the project owner approves the evidence and operational controls.

Never put provider secrets in this template, source control or browser code. Never store raw card data. The adapter interface does not certify PCI DSS compliance or provider integration.

## Executable pure domain helpers

`domain.mjs` exports deterministic helpers for:
- allowed order-state transitions;
- inventory reservation arithmetic that rejects overselling;
- balanced single-currency double-entry journal validation;
- reversal-line generation without mutating the posted source lines;
- versioned commission calculation in integer minor units with explicit rounding;
- wallet available-balance calculation from posted ledger entries and active holds.

Run the combined tests:

```bash
node --test tests/*.test.mjs
```

These helpers do not persist state or provide transactions, concurrency locks, tenant isolation, actor authorization, idempotency storage, immutable-ledger enforcement or settlement operations. Enforce those invariants in the database and server application as well.

## Executable input-boundary checks

`validation.mjs` contains provider-neutral runtime checks for payment initiation, refund limits and normalized provider responses. They enforce safe integer minor units, three-letter uppercase currency-code format, deployment-allowlisted HTTPS return URLs, bounded idempotency keys/metadata, refund totals against trusted captured-payment data, and provider/order/amount consistency.

Run:

```bash
node --test tests/*.test.mjs
```

The validator requires an explicit `supportedCurrencies` allowlist and also checks the three-letter uppercase format. The allowlist must be populated from the project's approved currency set; it is not an embedded copy of the full ISO 4217 registry. These functions do not implement a payment provider, database idempotency store, accounting ledger, PCI controls or webhook verification.
