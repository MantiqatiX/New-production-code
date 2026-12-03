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
