import assert from "node:assert/strict";
import test from "node:test";
import {
  validatePaymentIntentRequest,
  validatePaymentIntentResult,
  validateRefundRequest,
} from "../validation.mjs";

const supportedCurrencies = new Set(["EGP"]);
const allowedReturnOrigins = new Set(["https://shop.example.com"]);
const allowedCheckoutOrigins = new Set(["https://checkout.provider.example"]);
const money = { amountMinor: 12500, currency: "EGP" };
const paymentRequest = {
  tenantId: "tenant-1",
  orderId: "order-1",
  amount: money,
  idempotencyKey: "payment-order-1-attempt-1",
  returnUrl: "https://shop.example.com/payment/return",
};
const clone = (value) => structuredClone(value);

test("accepts a valid server-side payment request", () => {
  assert.deepEqual(validatePaymentIntentRequest(paymentRequest, { allowedReturnOrigins, supportedCurrencies }), []);
});

test("rejects fractional, unsafe, negative and zero minor-unit amounts", () => {
  for (const amountMinor of [12.5, Number.MAX_SAFE_INTEGER + 1, -1, 0]) {
    const candidate = clone(paymentRequest);
    candidate.amount.amountMinor = amountMinor;
    assert.ok(validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies }).some((error) => error.includes("positive safe integer")));
  }
});

test("rejects malformed currency values", () => {
  const candidate = clone(paymentRequest);
  candidate.amount.currency = "egp";
  assert.ok(validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies }).some((error) => error.includes("ISO 4217")));
});

test("rejects non-HTTPS, non-allowlisted and credential-bearing return URLs", () => {
  for (const returnUrl of [
    "http://shop.example.com/return",
    "https://attacker.example/return",
    "https://user:password@shop.example.com/return",
    "https://shop.example.com/return#paid",
  ]) {
    const candidate = { ...paymentRequest, returnUrl };
    assert.ok(validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies }).length > 0);
  }
});

test("requires a bounded idempotency key and validates metadata", () => {
  const candidate = { ...paymentRequest, idempotencyKey: "short", metadata: { "bad key": 7 } };
  const errors = validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies });
  assert.ok(errors.some((error) => error.includes("idempotencyKey")));
  assert.ok(errors.some((error) => error.includes("metadata keys")));
  assert.ok(errors.some((error) => error.includes("metadata values")));
});

test("rejects more than 32 metadata entries", () => {
  const metadata = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`key_${i}`, "value"]));
  assert.ok(validatePaymentIntentRequest({ ...paymentRequest, metadata }, { allowedReturnOrigins, supportedCurrencies })
    .some((error) => error.includes("at most 32")));
});

test("accepts a refund that does not exceed the trusted remaining amount", () => {
  const refund = {
    tenantId: "tenant-1", orderId: "order-1", providerPaymentId: "pay-1",
    amount: { amountMinor: 2500, currency: "EGP" },
    idempotencyKey: "refund-order-1-attempt-1", reasonCode: "customer_return",
  };
  assert.deepEqual(validateRefundRequest(refund, {
    paidAmountMinor: 12500, alreadyRefundedMinor: 5000, paidCurrency: "EGP", supportedCurrencies,
  }), []);
});

test("rejects refunds exceeding the remaining amount or changing currency", () => {
  const refund = {
    tenantId: "tenant-1", orderId: "order-1", providerPaymentId: "pay-1",
    amount: { amountMinor: 8000, currency: "USD" },
    idempotencyKey: "refund-order-1-attempt-2", reasonCode: "customer_return",
  };
  const errors = validateRefundRequest(refund, {
    paidAmountMinor: 12500, alreadyRefundedMinor: 5000, paidCurrency: "EGP", supportedCurrencies,
  });
  assert.ok(errors.some((error) => error.includes("remaining captured amount")));
  assert.ok(errors.some((error) => error.includes("captured payment currency")));
});

test("accepts provider result only when it matches trusted order, amount and allowlisted checkout origin", () => {
  const intent = {
    provider: "example-provider",
    providerPaymentId: "provider-pay-1",
    orderId: "order-1",
    amount: money,
    status: "REQUIRES_ACTION",
    checkoutUrl: "https://checkout.provider.example/session/abc",
  };
  assert.deepEqual(validatePaymentIntentResult(paymentRequest, intent, { allowedCheckoutOrigins, supportedCurrencies }), []);
});

test("rejects provider amount, order, status and checkout-origin tampering", () => {
  const intent = {
    provider: "example-provider",
    providerPaymentId: "provider-pay-1",
    orderId: "another-order",
    amount: { amountMinor: 12501, currency: "EGP" },
    status: "REQUIRES_ACTION",
    checkoutUrl: "https://evil.example/session/abc",
  };
  const errors = validatePaymentIntentResult(paymentRequest, intent, { allowedCheckoutOrigins, supportedCurrencies });
  assert.ok(errors.some((error) => error.includes("order ID")));
  assert.ok(errors.some((error) => error.includes("amount/currency")));
  assert.ok(errors.some((error) => error.includes("origin is not allowlisted")));
});

test("rejects idempotency keys containing whitespace or unsafe characters", () => {
  const candidate = { ...paymentRequest, idempotencyKey: "payment key contains spaces" };
  assert.ok(validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies })
    .some((error) => error.includes("idempotencyKey")));
});

test("rejects metadata values containing control characters", () => {
  const candidate = { ...paymentRequest, metadata: { reference: "valid\\nforbidden" } };
  assert.ok(validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies })
    .some((error) => error.includes("control-character-free")));
});

test("rejects a provider response when the trusted request has no valid amount", () => {
  const request = { ...paymentRequest, amount: { amountMinor: 1.5, currency: "EGP" } };
  const intent = {
    provider: "example-provider",
    providerPaymentId: "provider-pay-1",
    orderId: "order-1",
    amount: { amountMinor: 1.5, currency: "EGP" },
    status: "PENDING",
  };
  assert.ok(validatePaymentIntentResult(request, intent).some((error) => error.includes("request.amount.amountMinor")));
});

test("rejects a currency that is well-formed but not enabled for this application", () => {
  const candidate = clone(paymentRequest);
  candidate.amount.currency = "USD";
  assert.ok(validatePaymentIntentRequest(candidate, { allowedReturnOrigins, supportedCurrencies })
    .some((error) => error.includes("supported-currency allowlist")));
});
