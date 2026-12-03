import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const contractPath = resolve(root, "ops/p5/commerce-contract.json");
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const hasText = (value) => typeof value === "string" && value.trim().length > 0;

export function validateP5CommerceContract(contract) {
  const errors = [];
  const requireTrue = (object, key, path) => {
    if (object?.[key] !== true) errors.push(`${path}.${key} must be true.`);
  };
  const requireStatus = (object, key, allowed, path = key) => {
    if (!allowed.includes(object?.[key])) errors.push(`${path}.${key} has an unsupported status.`);
  };
  const requireVerificationEvidence = (object, path, { implementation = true } = {}) => {
    if (implementation && !hasText(object?.implementation_ref)) errors.push(`${path}.implementation_ref is required for a verified capability.`);
    if (!hasText(object?.evidence_ref)) errors.push(`${path}.evidence_ref is required for a verified capability.`);
    if (!hasText(object?.reviewer)) errors.push(`${path}.reviewer is required for a verified capability.`);
    const timestamp = object?.verified_at_utc;
    if (typeof timestamp !== "string" || !timestamp.endsWith("Z") || Number.isNaN(Date.parse(timestamp))) {
      errors.push(`${path}.verified_at_utc must be a valid UTC timestamp.`);
    }
  };

  if (!isObject(contract)) return ["Contract must be a JSON object."];
  if (contract.schema_version !== 1) errors.push("schema_version must be 1.");
  if (contract.contract_kind !== "reusable-commerce-template") errors.push("contract_kind must identify a reusable commerce template.");
  if (contract.release_gate !== "BLOCKED_UNTIL_PROJECT_EVIDENCE") errors.push("release_gate must remain BLOCKED_UNTIL_PROJECT_EVIDENCE in the reusable baseline.");

  const money = contract.money;
  if (!isObject(money)) {
    errors.push("money is required.");
  } else {
    if (money.representation !== "integer_minor_units") errors.push("Money must use integer minor units.");
    if (money.currency !== "ISO_4217") errors.push("Money must use an explicit ISO 4217 currency code.");
    if (money.binary_floating_point_allowed !== false) errors.push("Binary floating point must be prohibited for money.");
    if (money.client_totals_are_authoritative !== false) errors.push("Client-supplied totals must never be authoritative.");
  }

  const sections = [
    ["orders", ["NOT_IMPLEMENTED", "IMPLEMENTED_PENDING_VERIFICATION", "VERIFIED"]],
    ["inventory", ["NOT_IMPLEMENTED", "IMPLEMENTED_PENDING_VERIFICATION", "VERIFIED"]],
    ["accounting", ["NOT_IMPLEMENTED", "IMPLEMENTED_PENDING_VERIFICATION", "VERIFIED"]],
    ["commissions", ["NOT_IMPLEMENTED", "IMPLEMENTED_PENDING_VERIFICATION", "VERIFIED"]],
    ["wallets", ["NOT_IMPLEMENTED", "IMPLEMENTED_PENDING_VERIFICATION", "VERIFIED"]],
    ["settlements", ["NOT_IMPLEMENTED", "IMPLEMENTED_PENDING_VERIFICATION", "VERIFIED"]]
  ];
  for (const [name, allowed] of sections) {
    const section = contract[name];
    if (!isObject(section)) {
      errors.push(`${name} is required.`);
      continue;
    }
    requireStatus(section, "status", allowed, name);
    if (section.status === "IMPLEMENTED_PENDING_VERIFICATION" && !hasText(section.implementation_ref)) {
      errors.push(`${name}.implementation_ref is required when implementation is pending verification.`);
    }
    if (section.status === "VERIFIED") requireVerificationEvidence(section, name);
  }

  requireTrue(contract.orders, "guarded_state_transitions", "orders");
  requireTrue(contract.orders, "tenant_scope_required", "orders");
  requireTrue(contract.orders, "idempotency_required", "orders");
  requireTrue(contract.inventory, "append_only_movements", "inventory");
  requireTrue(contract.inventory, "reservation_expiry_required", "inventory");
  if (contract.inventory?.negative_stock_allowed !== false) errors.push("Negative stock must be disabled by default.");
  requireTrue(contract.accounting, "double_entry_required", "accounting");
  requireTrue(contract.accounting, "posted_entries_immutable", "accounting");
  requireTrue(contract.accounting, "corrections_use_reversals", "accounting");
  requireTrue(contract.commissions, "versioned_rules_required", "commissions");
  requireTrue(contract.commissions, "calculation_server_side", "commissions");
  requireTrue(contract.wallets, "append_only_ledger_required", "wallets");
  if (contract.wallets?.client_balance_writes_allowed !== false) errors.push("Client balance writes must be prohibited.");

  const payments = contract.payments;
  if (!isObject(payments)) {
    errors.push("payments is required.");
  } else {
    requireStatus(payments, "status", ["NOT_CONFIGURED", "SANDBOX_PENDING", "VERIFIED"]);
    if (payments.status === "VERIFIED" || payments.status === "SANDBOX_PENDING") {
      if (!hasText(payments.provider) || !hasText(payments.sandbox_evidence_ref)) errors.push("Configured payment processing requires provider and sandbox evidence references.");
    }
    if (payments.live_processing_enabled !== false) errors.push("Live payment processing must remain disabled in the reusable baseline.");
    if (payments.raw_card_data_storage_allowed !== false) errors.push("Raw card data storage must be prohibited.");
    if (payments.status === "NOT_CONFIGURED" && payments.provider !== null) errors.push("An unconfigured payment provider must be null.");
    if (!hasText(payments.adapter_ref)) errors.push("Payment adapter reference is required.");
    if (payments.status === "VERIFIED") requireVerificationEvidence(payments, "payments");
  }

  const webhooks = contract.webhooks;
  if (!isObject(webhooks)) {
    errors.push("webhooks is required.");
  } else {
    requireStatus(webhooks, "status", ["NOT_CONFIGURED", "SANDBOX_PENDING", "VERIFIED"]);
    for (const key of ["signature_verification_required", "raw_body_verification_required", "replay_protection_required", "durable_inbox_required", "idempotent_processing_required", "dead_letter_path_required"]) {
      requireTrue(webhooks, key, "webhooks");
    }
    if (webhooks.status === "SANDBOX_PENDING" || webhooks.status === "VERIFIED") {
      if (!hasText(webhooks.provider) || !hasText(webhooks.sandbox_evidence_ref)) {
        errors.push("Configured webhooks require provider and sandbox evidence references.");
      }
    }
    if (webhooks.status === "VERIFIED") requireVerificationEvidence(webhooks, "webhooks");
  }

  requireTrue(contract.settlements, "provider_reconciliation_required", "settlements");
  requireTrue(contract.settlements, "unresolved_differences_must_block_close", "settlements");

  const security = contract.security;
  if (!isObject(security)) {
    errors.push("security is required.");
  } else {
    for (const key of ["tenant_isolation_required", "server_side_authority_required", "audit_trail_required"]) requireTrue(security, key, "security");
    if (security.secrets_in_source_control_allowed !== false) errors.push("Secrets in source control must be prohibited.");
    if (security.secrets_in_client_bundle_allowed !== false) errors.push("Secrets in client bundles must be prohibited.");
  }

  if (contract.release_gate === "PRODUCTION_APPROVED") {
    const verified = [...sections.map(([name]) => contract[name]?.status === "VERIFIED"),
      payments?.status === "VERIFIED", webhooks?.status === "VERIFIED"];
    if (!verified.every(Boolean)) errors.push("Production approval requires all commerce domains, payments and webhooks to be VERIFIED.");
  }
  return errors;
}

async function main() {
  let contract;
  try {
    contract = JSON.parse(await readFile(contractPath, "utf8"));
  } catch (error) {
    console.error(`Unable to read P5 commerce contract: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  const errors = validateP5CommerceContract(contract);
  if (errors.length) {
    console.error("P5 commerce contract: FAIL");
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log("P5 commerce contract structure: PASS");
  console.log(`Release gate: ${contract.release_gate}`);
  console.log("This validates safe defaults and metadata only; no payment or financial operation was executed.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
