import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateP5CommerceContract } from "./p5-commerce-check.mjs";

const contract = JSON.parse(await readFile(new URL("../ops/p5/commerce-contract.json", import.meta.url), "utf8"));

test("baseline commerce contract passes with live processing disabled", () => {
  assert.deepEqual(validateP5CommerceContract(contract), []);
});

test("rejects a release gate opened before project evidence", () => {
  const candidate = structuredClone(contract);
  candidate.release_gate = "PRODUCTION_APPROVED";
  assert.ok(validateP5CommerceContract(candidate).some((error) => error.includes("release_gate")));
});

test("rejects client-controlled wallet balances", () => {
  const candidate = structuredClone(contract);
  candidate.wallets.client_balance_writes_allowed = true;
  assert.ok(validateP5CommerceContract(candidate).some((error) => error.includes("Client balance writes")));
});

test("rejects floating-point money and client-authoritative totals", () => {
  const candidate = structuredClone(contract);
  candidate.money.binary_floating_point_allowed = true;
  candidate.money.client_totals_are_authoritative = true;
  const errors = validateP5CommerceContract(candidate);
  assert.ok(errors.some((error) => error.includes("Binary floating point")));
  assert.ok(errors.some((error) => error.includes("Client-supplied totals")));
});

test("rejects enabling live payment processing in the reusable baseline", () => {
  const candidate = structuredClone(contract);
  candidate.payments.live_processing_enabled = true;
  assert.ok(validateP5CommerceContract(candidate).some((error) => error.includes("Live payment processing")));
});

test("requires webhook signature, replay and durable processing controls", () => {
  const candidate = structuredClone(contract);
  candidate.webhooks.signature_verification_required = false;
  candidate.webhooks.replay_protection_required = false;
  candidate.webhooks.durable_inbox_required = false;
  const errors = validateP5CommerceContract(candidate);
  assert.ok(errors.some((error) => error.includes("signature_verification_required")));
  assert.ok(errors.some((error) => error.includes("replay_protection_required")));
  assert.ok(errors.some((error) => error.includes("durable_inbox_required")));
});

test("rejects raw card storage and client-bundle secrets", () => {
  const candidate = structuredClone(contract);
  candidate.payments.raw_card_data_storage_allowed = true;
  candidate.security.secrets_in_client_bundle_allowed = true;
  const errors = validateP5CommerceContract(candidate);
  assert.ok(errors.some((error) => error.includes("Raw card data")));
  assert.ok(errors.some((error) => error.includes("client bundles")));
});

test("rejects a financial domain marked VERIFIED without implementation and review evidence", () => {
  const candidate = structuredClone(contract);
  candidate.accounting.status = "VERIFIED";
  const errors = validateP5CommerceContract(candidate);
  assert.ok(errors.some((error) => error.includes("accounting.implementation_ref")));
  assert.ok(errors.some((error) => error.includes("accounting.evidence_ref")));
  assert.ok(errors.some((error) => error.includes("accounting.reviewer")));
  assert.ok(errors.some((error) => error.includes("accounting.verified_at_utc")));
});

test("accepts a domain marked VERIFIED only with complete UTC evidence", () => {
  const candidate = structuredClone(contract);
  Object.assign(candidate.orders, {
    status: "VERIFIED",
    implementation_ref: "src/orders/",
    evidence_ref: "evidence://orders-state-machine-tests",
    reviewer: "security-review",
    verified_at_utc: "2026-12-04T10:00:00Z",
  });
  assert.deepEqual(validateP5CommerceContract(candidate), []);
});

test("requires provider sandbox and verification evidence before webhook VERIFIED", () => {
  const candidate = structuredClone(contract);
  candidate.webhooks.status = "VERIFIED";
  const errors = validateP5CommerceContract(candidate);
  assert.ok(errors.some((error) => error.includes("webhooks require provider and sandbox evidence")));
  assert.ok(errors.some((error) => error.includes("webhooks.evidence_ref")));
});

test("requires an evidence-backed sandbox and reviewer before payment VERIFIED", () => {
  const candidate = structuredClone(contract);
  candidate.payments.status = "VERIFIED";
  candidate.payments.provider = "example-provider";
  candidate.payments.sandbox_evidence_ref = "evidence://sandbox";
  const errors = validateP5CommerceContract(candidate);
  assert.ok(errors.some((error) => error.includes("payments.implementation_ref")));
  assert.ok(errors.some((error) => error.includes("payments.evidence_ref")));
  assert.ok(errors.some((error) => error.includes("payments.reviewer")));
});

test("refuses to weaken settlement reconciliation controls", () => {
  const candidate = structuredClone(contract);
  candidate.settlements.unresolved_differences_must_block_close = false;
  assert.ok(validateP5CommerceContract(candidate).some((error) => error.includes("unresolved_differences_must_block_close")));
});
