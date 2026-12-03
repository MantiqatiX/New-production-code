import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const contractPath = resolve(repositoryRoot, "ops/p4/operations-contract.json");

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = (value) => typeof value === "string" && value.trim().length > 0;
const validStatus = (value) => ["NOT_CONFIGURED", "CONFIGURED_PENDING_VERIFICATION", "VERIFIED"].includes(value);
const validUtcTimestamp = (value) => {
  if (typeof value !== "string") return false;
  const match = /^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2})(?:\\.(\\d{1,3}))?Z$/.exec(value);
  if (!match) return false;
  const canonical = `${match[1]}.${(match[2] ?? "").padEnd(3, "0")}Z`;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === canonical;
};

export function validateP4Contract(contract) {
  const errors = [];
  const add = (message) => errors.push(message);

  if (!isObject(contract)) return ["Contract must be a JSON object."];
  if (contract.schema_version !== 1) add("schema_version must be 1.");
  if (contract.contract_kind !== "reusable-project-template") add("contract_kind must identify a reusable project template.");
  if (!["BLOCKED_UNTIL_PROJECT_EVIDENCE", "CONTROLLED_STAGING_ONLY", "P4_COMPLETE"].includes(contract.release_gate)) {
    add("release_gate must be BLOCKED_UNTIL_PROJECT_EVIDENCE, CONTROLLED_STAGING_ONLY or P4_COMPLETE; P5 release approval is separate.");
  }

  const environments = contract.environments;
  const requiredEnvironments = ["development", "preview", "production"];
  if (!isObject(environments)) {
    add("environments must be an object.");
  } else {
    for (const name of requiredEnvironments) {
      const env = environments[name];
      if (!isObject(env)) {
        add(`environments.${name} is required.`);
        continue;
      }
      if (!validStatus(env.status)) add(`environments.${name}.status is invalid.`);
      if (env.status === "VERIFIED") {
        if (!nonEmpty(env.origin)) {
          add(`environments.${name}.origin is required when VERIFIED.`);
        } else {
          try {
            const parsed = new URL(env.origin);
            if (name === "production" && parsed.protocol !== "https:") add("production origin must use HTTPS.");
          } catch {
            add(`environments.${name}.origin must be a valid URL.`);
          }
        }
        if (!nonEmpty(env.data_boundary)) add(`environments.${name}.data_boundary is required when VERIFIED.`);
        if (!nonEmpty(env.secret_scope)) add(`environments.${name}.secret_scope is required when VERIFIED.`);
        if (!nonEmpty(env.evidence_ref)) add(`environments.${name}.evidence_ref is required when VERIFIED.`);
      }
    }
    const verifiedBoundaries = requiredEnvironments
      .map((name) => environments[name])
      .filter((env) => isObject(env) && env.status === "VERIFIED")
      .map((env) => env.data_boundary)
      .filter(nonEmpty);
    if (new Set(verifiedBoundaries).size !== verifiedBoundaries.length) {
      add("Verified environments must use distinct data_boundary values.");
    }
    if (environments.production?.status === "VERIFIED" &&
        requiredEnvironments.some((name) => environments[name]?.status !== "VERIFIED")) {
      add("Production cannot be VERIFIED before development and preview are VERIFIED.");
    }
  }

  const secrets = contract.secret_management;
  if (!isObject(secrets)) {
    add("secret_management is required.");
  } else {
    if (!validStatus(secrets.status)) add("secret_management.status is invalid.");
    if (secrets.source_control_secrets_allowed !== false) add("Secrets must be prohibited from source control.");
    if (secrets.client_bundle_secrets_allowed !== false) add("Secrets must be prohibited from client bundles.");
    if (secrets.separate_scope_per_environment !== true) add("Secret scopes must be separated per environment.");
    if (secrets.status === "VERIFIED" && (!nonEmpty(secrets.provider) || !nonEmpty(secrets.rotation_procedure_ref) || !nonEmpty(secrets.evidence_ref))) {
      add("Verified secret management requires a provider, rotation procedure and evidence reference.");
    }
  }

  const backup = contract.backup_restore;
  if (!isObject(backup)) {
    add("backup_restore is required.");
  } else {
    if (!validStatus(backup.status)) add("backup_restore.status is invalid.");
    if (backup.encrypted_in_transit !== true) add("Backups must be encrypted in transit.");
    if (backup.encrypted_at_rest !== true) add("Backups must be encrypted at rest.");
    if (backup.deletion_protection !== true) add("Backups must have deletion protection or an approved equivalent.");
    if (!Array.isArray(backup.included_scopes) || !backup.included_scopes.includes("database")) add("Backup scope must include the database.");
    if (!Array.isArray(backup.excluded_scopes) || !backup.excluded_scopes.includes("raw_secret_values")) add("Raw secret values must be excluded from backups.");
    for (const key of ["retention_days", "rpo_target_minutes", "rto_target_minutes"]) {
      const value = backup[key];
      if (value !== null && (!Number.isInteger(value) || value <= 0)) add(`backup_restore.${key} must be a positive integer or null.`);
    }
    const drill = backup.restore_drill;
    if (!isObject(drill) || !["NOT_RUN", "PASS", "FAIL"].includes(drill.status)) {
      add("backup_restore.restore_drill must have status NOT_RUN, PASS or FAIL.");
    } else if (drill.status === "PASS") {
      if (!nonEmpty(drill.evidence_ref)) add("A passed restore drill requires evidence_ref.");
      if (!nonEmpty(drill.backup_ref)) add("A passed restore drill requires backup_ref.");
      if (!validUtcTimestamp(drill.restored_at_utc)) add("A passed restore drill requires a valid ISO-8601 UTC restored_at_utc timestamp.");
      if (!nonEmpty(drill.restore_environment) || drill.restore_environment.toLowerCase() === "production") {
        add("A passed restore drill must identify an isolated non-production environment.");
      }
      if (!Number.isInteger(drill.measured_rpo_minutes) || drill.measured_rpo_minutes < 0) add("A passed restore drill requires measured RPO minutes.");
      if (!Number.isInteger(drill.measured_rto_minutes) || drill.measured_rto_minutes <= 0) add("A passed restore drill requires measured RTO minutes.");
      if (drill.integrity_checks_passed !== true) add("A passed restore drill requires successful integrity checks.");
      if (!Number.isInteger(backup.rpo_target_minutes) || !Number.isInteger(backup.rto_target_minutes)) add("A passed restore drill requires approved RPO and RTO targets.");
      if (Number.isInteger(drill.measured_rpo_minutes) && Number.isInteger(backup.rpo_target_minutes) && drill.measured_rpo_minutes > backup.rpo_target_minutes) add("Measured RPO exceeds its approved target.");
      if (Number.isInteger(drill.measured_rto_minutes) && Number.isInteger(backup.rto_target_minutes) && drill.measured_rto_minutes > backup.rto_target_minutes) add("Measured RTO exceeds its approved target.");
    }
    if (backup.status === "VERIFIED" &&
        (!nonEmpty(backup.provider_adapter) || !nonEmpty(backup.backup_job_evidence_ref) ||
         !Number.isInteger(backup.retention_days) || backup.retention_days <= 0 ||
         !Number.isInteger(backup.rpo_target_minutes) || backup.rpo_target_minutes <= 0 ||
         !Number.isInteger(backup.rto_target_minutes) || backup.rto_target_minutes <= 0 ||
         drill?.status !== "PASS")) {
      add("Verified backup/restore requires provider, backup-job evidence, retention, approved RPO/RTO targets and a passed restore drill.");
    }
  }

  const observability = contract.observability;
  if (!isObject(observability)) {
    add("observability is required.");
  } else {
    if (!validStatus(observability.status)) add("observability.status is invalid.");
    if (observability.structured_logs !== true || observability.correlation_ids !== true) add("Observability must require structured logs and correlation IDs.");
    if (observability.redact_credentials !== true || observability.redact_personal_data !== true) add("Observability must redact credentials and personal data.");
    if (!Array.isArray(observability.required_metrics) || !["availability", "error_rate", "latency", "saturation"].every((metric) => observability.required_metrics.includes(metric))) {
      add("Observability must include availability, error_rate, latency and saturation metrics.");
    }
    if (observability.status === "VERIFIED" &&
        (!nonEmpty(observability.provider) || !nonEmpty(observability.alert_owner) ||
         !nonEmpty(observability.runbook_ref) || !nonEmpty(observability.configuration_evidence_ref))) {
      add("Verified observability requires a provider, named alert owner, runbook and configuration evidence.");
    }

    const alertDrill = observability.alert_delivery_drill;
    if (!isObject(alertDrill) || !["NOT_RUN", "PASS", "FAIL"].includes(alertDrill.status)) {
      add("observability.alert_delivery_drill must have status NOT_RUN, PASS or FAIL.");
    } else if (alertDrill.status === "PASS") {
      if (!nonEmpty(alertDrill.evidence_ref) || !validUtcTimestamp(alertDrill.tested_at_utc) ||
          !nonEmpty(alertDrill.alert_received_by) || !nonEmpty(alertDrill.synthetic_signal) ||
          alertDrill.recovery_confirmed !== true) {
        add("A passed alert delivery drill requires evidence, timestamp, recipient, synthetic signal and confirmed recovery.");
      }
    }

    if (observability.status === "VERIFIED" && alertDrill?.status !== "PASS") {
      add("Verified observability requires a passed alert delivery drill.");
    }
  }


  const incident = contract.incident_response;
  if (!isObject(incident)) {
    add("incident_response is required.");
  } else {
    if (!validStatus(incident.status)) add("incident_response.status is invalid.");
    const drill = incident.tabletop_drill;
    if (!isObject(drill) || !["NOT_RUN", "PASS", "FAIL"].includes(drill.status)) {
      add("incident_response.tabletop_drill must have status NOT_RUN, PASS or FAIL.");
    } else if (drill.status === "PASS") {
      if (!nonEmpty(drill.evidence_ref) || !validUtcTimestamp(drill.completed_at_utc) || drill.actions_tracked !== true) {
        add("A passed incident tabletop drill requires evidence, completion time and tracked follow-up actions.");
      }
    }
    if (incident.status === "VERIFIED" &&
        (!nonEmpty(incident.incident_owner) || !nonEmpty(incident.escalation_route) ||
         !nonEmpty(incident.runbook_ref) || drill?.status !== "PASS")) {
      add("Verified incident response requires a named owner, escalation route, runbook and passed tabletop drill.");
    }
  }

  const rollback = contract.rollback;
  if (!isObject(rollback)) {
    add("rollback is required.");
  } else {
    if (!validStatus(rollback.status)) add("rollback.status is invalid.");
    if (rollback.application_strategy !== "previous_immutable_artifact") add("Rollback must use a previous immutable application artifact.");
    if (!["forward_fix_or_verified_restore", "reviewed_forward_fix_or_verified_restore"].includes(rollback.database_strategy)) {
      add("Database rollback strategy must avoid unreviewed destructive down-migrations.");
    }
    const drill = rollback.drill;
    if (!isObject(drill) || !["NOT_RUN", "PASS", "FAIL"].includes(drill.status)) {
      add("rollback.drill must have status NOT_RUN, PASS or FAIL.");
    } else if (drill.status === "PASS") {
      if (!nonEmpty(drill.evidence_ref) || !nonEmpty(drill.previous_artifact_ref) || !validUtcTimestamp(drill.completed_at_utc) || drill.health_checks_passed !== true) {
        add("A passed rollback drill requires evidence, previous artifact, completion time and successful health checks.");
      }
    }
    if (rollback.status === "VERIFIED" && drill?.status !== "PASS") add("Verified rollback requires a passed rollback drill.");
  }

  const allOperationalGatesVerified =
    isObject(environments) &&
    requiredEnvironments.every((name) => environments[name]?.status === "VERIFIED") &&
    secrets?.status === "VERIFIED" &&
    backup?.status === "VERIFIED" &&
    observability?.status === "VERIFIED" &&
    incident?.status === "VERIFIED" &&
    rollback?.status === "VERIFIED";

  if (contract.release_gate === "P4_COMPLETE" && !allOperationalGatesVerified) {
    add("P4_COMPLETE is forbidden until all P4 operational gates are VERIFIED.");
  }
  if (contract.release_gate === "CONTROLLED_STAGING_ONLY" &&
      (environments?.development?.status !== "VERIFIED" ||
       environments?.preview?.status !== "VERIFIED" ||
       environments?.production?.status === "VERIFIED")) {
    add("CONTROLLED_STAGING_ONLY requires verified development and preview, while production remains unverified.");
  }

  return errors;
}

async function main() {
  let parsed;
  try {
    parsed = JSON.parse(await readFile(contractPath, "utf8"));
  } catch (error) {
    console.error(`Unable to read operations contract: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const errors = validateP4Contract(parsed);
  if (errors.length > 0) {
    console.error("P4 operations contract: FAIL");
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
    return;
  }

  console.log("P4 operations contract structure: PASS");
  console.log(`Deployment gate: ${parsed.release_gate}`);
  console.log("This check validates metadata and safe defaults only; it does not verify live infrastructure.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
