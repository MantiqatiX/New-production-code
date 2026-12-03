import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateP4Contract } from "./p4-operations-check.mjs";

const baseline = JSON.parse(await readFile(new URL("../ops/p4/operations-contract.json", import.meta.url), "utf8"));
const clone = () => structuredClone(baseline);

test("baseline contract is structurally valid and remains blocked", () => {
  assert.deepEqual(validateP4Contract(baseline), []);
  assert.equal(baseline.release_gate, "BLOCKED_UNTIL_PROJECT_EVIDENCE");
  assert.equal(baseline.backup_restore.restore_drill.status, "NOT_RUN");
  assert.equal(baseline.rollback.drill.status, "NOT_RUN");
});

test("rejects secrets stored in source control or client bundles", () => {
  const contract = clone();
  contract.secret_management.source_control_secrets_allowed = true;
  contract.secret_management.client_bundle_secrets_allowed = true;
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("source control")));
  assert.ok(errors.some((error) => error.includes("client bundles")));
});

test("rejects an environment marked verified without evidence and isolated boundary", () => {
  const contract = clone();
  contract.environments.preview.status = "VERIFIED";
  contract.environments.preview.origin = "https://preview.example.invalid";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("preview.data_boundary")));
  assert.ok(errors.some((error) => error.includes("preview.secret_scope")));
  assert.ok(errors.some((error) => error.includes("preview.evidence_ref")));
});

test("rejects production over HTTP and shared verified data boundaries", () => {
  const contract = clone();
  for (const [name, origin] of [
    ["development", "https://dev.example.invalid"],
    ["preview", "https://preview.example.invalid"],
    ["production", "http://app.example.invalid"]
  ]) {
    contract.environments[name] = {
      status: "VERIFIED",
      origin,
      data_boundary: "same-database",
      secret_scope: name,
      evidence_ref: "evidence://environment-review"
    };
  }
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("HTTPS")));
  assert.ok(errors.some((error) => error.includes("distinct data_boundary")));
});

test("rejects a restore drill marked PASS without evidence or successful integrity checks", () => {
  const contract = clone();
  contract.backup_restore.restore_drill.status = "PASS";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("evidence_ref")));
  assert.ok(errors.some((error) => error.includes("integrity checks")));
  assert.ok(errors.some((error) => error.includes("non-production")));
});

test("rejects backup verification without an actual passed restore drill", () => {
  const contract = clone();
  contract.backup_restore.status = "VERIFIED";
  contract.backup_restore.provider_adapter = "generic-provider";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("passed restore drill")));
});

test("rejects observability that does not redact sensitive data", () => {
  const contract = clone();
  contract.observability.redact_credentials = false;
  contract.observability.redact_personal_data = false;
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("redact credentials and personal data")));
});

test("rejects incident response verification without a named owner and tabletop evidence", () => {
  const contract = clone();
  contract.incident_response.status = "VERIFIED";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("named owner")));
  assert.ok(errors.some((error) => error.includes("tabletop drill")));
});

test("rejects an incident tabletop PASS without evidence and tracked actions", () => {
  const contract = clone();
  contract.incident_response.tabletop_drill.status = "PASS";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("evidence")));
  assert.ok(errors.some((error) => error.includes("tracked follow-up actions")));
});

test("rejects verified observability without a passed alert delivery drill", () => {
  const contract = clone();
  contract.observability.status = "VERIFIED";
  contract.observability.provider = "example-monitor";
  contract.observability.alert_owner = "on-call-team";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("passed alert delivery drill")));
});

test("rejects an alert delivery PASS without receipt and recovery evidence", () => {
  const contract = clone();
  contract.observability.alert_delivery_drill.status = "PASS";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("alert delivery drill requires evidence")));
  assert.ok(errors.some((error) => error.includes("confirmed recovery")));
});

test("rejects P4 completion while any operational gate is unverified", () => {
  const contract = clone();
  contract.release_gate = "P4_COMPLETE";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("all P4 operational gates")));
});

test("rejects production approval as a P4 state; P5 approval is separate", () => {
  const contract = clone();
  contract.release_gate = "PRODUCTION_APPROVED";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("P5 release approval is separate")));
});

test("rejects verified backup configuration without backup-job evidence and approved objectives", () => {
  const contract = clone();
  contract.backup_restore.status = "VERIFIED";
  contract.backup_restore.provider_adapter = "provider-adapter";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("backup-job evidence")));
});

test("requires verified development and preview, but not verified production, for controlled staging", () => {
  const contract = clone();
  contract.release_gate = "CONTROLLED_STAGING_ONLY";
  const errors = validateP4Contract(contract);
  assert.ok(errors.some((error) => error.includes("verified development and preview")));
});

test("rejects a restore drill with a non-UTC or invalid calendar timestamp", () => {
  const contract = clone();
  contract.backup_restore.rpo_target_minutes = 10;
  contract.backup_restore.rto_target_minutes = 60;
  Object.assign(contract.backup_restore.restore_drill, {
    status: "PASS",
    evidence_ref: "evidence://restore",
    backup_ref: "backup://snapshot",
    restored_at_utc: "2026-02-31T10:00:00.000Z",
    restore_environment: "isolated-preview",
    measured_rpo_minutes: 2,
    measured_rto_minutes: 20,
    integrity_checks_passed: true,
  });
  assert.ok(validateP4Contract(contract).some((error) => error.includes("valid ISO-8601 UTC restored_at_utc")));
});

test("rejects an alert delivery drill with a local-offset timestamp", () => {
  const contract = clone();
  Object.assign(contract.observability.alert_delivery_drill, {
    status: "PASS",
    evidence_ref: "evidence://alert",
    tested_at_utc: "2026-12-04T12:00:00+02:00",
    alert_received_by: "on-call",
    synthetic_signal: "test-alert",
    recovery_confirmed: true,
  });
  assert.ok(validateP4Contract(contract).some((error) => error.includes("alert delivery drill requires evidence, timestamp")));
});

test("rejects an incident tabletop drill with a malformed completion timestamp", () => {
  const contract = clone();
  Object.assign(contract.incident_response.tabletop_drill, {
    status: "PASS",
    evidence_ref: "evidence://incident-tabletop",
    completed_at_utc: "yesterday",
    actions_tracked: true,
  });
  assert.ok(validateP4Contract(contract).some((error) => error.includes("tabletop drill requires evidence, completion time")));
});

test("rejects a rollback drill with a timestamp lacking the UTC marker", () => {
  const contract = clone();
  Object.assign(contract.rollback.drill, {
    status: "PASS",
    evidence_ref: "evidence://rollback",
    previous_artifact_ref: "artifact://previous",
    completed_at_utc: "2026-12-04T10:00:00",
    health_checks_passed: true,
  });
  assert.ok(validateP4Contract(contract).some((error) => error.includes("rollback drill requires evidence, previous artifact, completion time")));
});

test("accepts valid ISO-8601 UTC drill timestamps with or without milliseconds", () => {
  const contract = clone();
  contract.backup_restore.rpo_target_minutes = 10;
  contract.backup_restore.rto_target_minutes = 60;
  Object.assign(contract.backup_restore.restore_drill, {
    status: "PASS",
    evidence_ref: "evidence://restore",
    backup_ref: "backup://snapshot",
    restored_at_utc: "2026-12-04T10:00:00Z",
    restore_environment: "isolated-preview",
    measured_rpo_minutes: 2,
    measured_rto_minutes: 20,
    integrity_checks_passed: true,
  });
  Object.assign(contract.observability.alert_delivery_drill, {
    status: "PASS",
    evidence_ref: "evidence://alert",
    tested_at_utc: "2026-12-04T10:00:00.125Z",
    alert_received_by: "on-call",
    synthetic_signal: "test-alert",
    recovery_confirmed: true,
  });
  Object.assign(contract.incident_response.tabletop_drill, {
    status: "PASS",
    evidence_ref: "evidence://incident-tabletop",
    completed_at_utc: "2026-12-04T10:00:00.250Z",
    actions_tracked: true,
  });
  Object.assign(contract.rollback.drill, {
    status: "PASS",
    evidence_ref: "evidence://rollback",
    previous_artifact_ref: "artifact://previous",
    completed_at_utc: "2026-12-04T10:00:00.500Z",
    health_checks_passed: true,
  });
  assert.deepEqual(validateP4Contract(contract), []);
});
