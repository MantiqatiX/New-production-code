# Billing and Stripe — Hierarchical Audit Plan

Scope: `app/api/billing/`, `app/api/webhooks/stripe/`, subscription schema, and organization plan synchronization.

This is an audit/test plan. It does not claim that Stripe integration has passed production validation.

## 1. Authorization layer

### 1.1 Checkout
- [x] Requires an authenticated user.
- [x] Validates `orgId` as UUID.
- [x] Accepts only configured Stripe price IDs.
- [x] Requires owner/admin membership in the target organization.
- [ ] Test member/viewer denial and cross-tenant denial.
- [ ] Test malformed JSON, invalid UUID, unknown price, and missing configuration.

### 1.2 Billing Portal
- [x] Requires an authenticated owner/admin.
- [x] Resolves the Stripe customer from the selected organization's subscription records.
- [ ] Test no-customer, canceled-only, multiple-customer, and cross-tenant scenarios.

## 2. Checkout consistency

### 2.1 Existing-subscription check
The route checks for manageable subscriptions before creating a Checkout Session.

- [x] Existing active/trialing/past_due/incomplete subscriptions are directed to the portal.
- [ ] Test every status transition and expired/canceled subscription behavior.

### 2.2 Concurrency risk
The current flow performs a read/check and then calls Stripe. Two simultaneous requests can both pass the check before either Checkout Session is persisted as a subscription by a webhook.

**Required before production:** implement a database-backed per-organization checkout reservation (or an equivalent atomic mechanism), define reservation expiry/release behavior, and test parallel requests. A Stripe idempotency key alone must not be treated as a complete cross-price/per-organization lock without a defined lifecycle.

## 3. Stripe webhook trust boundary

### 3.1 Signature and event validation
- [x] Reads the raw request body.
- [x] Verifies `stripe-signature` using the configured webhook secret.
- [x] Rejects missing/invalid signatures.
- [x] Validates organization UUID, configured price, exactly one subscription item, and customer/tenant association before persistence.
- [ ] Exercise all checks with Stripe test-mode fixtures.

### 3.2 State reconciliation
- [x] Subscription update and invoice events retrieve the current Stripe subscription before writing.
- [x] Subscription persistence uses `stripe_subscription_id` as the upsert conflict key.
- [x] Organization plan is recalculated from stored active/trialing subscriptions.
- [ ] Define and test the access/grace-period policy for `past_due`, `unpaid`, and `paused`.
- [ ] Test delayed, duplicate, and out-of-order events.
- [ ] Decide whether a durable Stripe event ledger is required for observability/replay control; current database writes are mostly convergent, but there is no explicit event receipt/processing record.

## 4. Data model and tenant integrity

- [x] Subscription records are organization-scoped.
- [x] Stripe subscription ID is unique.
- [ ] Add tests that a subscription/customer cannot be reassigned to another organization.
- [ ] Define whether an organization may retain multiple active subscriptions.
- [ ] Add an atomic invariant preventing parallel checkout sessions from creating duplicate active subscriptions.

## 5. UI and reusable configuration

- [x] Monthly and annual Stripe price IDs are supported by server configuration.
- [ ] Add annual/monthly selection to the billing UI or explicitly document annual billing as unavailable in the UI.
- [ ] Verify all required Stripe environment variables in a clean independent deployment.
- [ ] Test customer portal return URL and Checkout success/cancel URLs.

## 6. Required test matrix

| Scenario | Expected result |
|---|---|
| Unauthenticated checkout | 401 |
| Member/viewer checkout | 403 |
| Unknown price ID | 400 |
| Existing manageable subscription | 409; direct user to portal |
| No Stripe customer for portal | 404 |
| Invalid webhook signature | 400 |
| Missing webhook configuration | 503 |
| Unknown price in subscription | Processing failure; no tenant plan update |
| Subscription linked to another organization | Processing failure; no reassignment |
| Duplicate update/payment event | Final stored state remains convergent |
| Two simultaneous Checkout requests for one organization | Only one valid reservation/session |
| Past-due subscription | Follows an explicit documented grace-period rule |

## Release gate

Billing remains **not certified** until the concurrency reservation is implemented, the status/grace-period policy is decided, and the test matrix passes in Stripe test mode.
