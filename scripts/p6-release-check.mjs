#!/usr/bin/env node
import fs from 'node:fs';

export const REQUIRED_GATES = [
  'build', 'typescript', 'lint', 'unit_tests', 'integration_tests',
  'browser_e2e', 'mobile', 'accessibility', 'performance',
  'security_review', 'backup_restore', 'rollback_drill', 'staging_smoke',
];

const fail = (errors, message) => errors.push(message);
const isSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value);
const isDigest = value => typeof value === 'string' && /^(sha256:)?[a-f0-9]{64}$/i.test(value);
const isUtc = value => {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d{1,3})?Z$/.exec(value);
  if (!match) return false;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return false;
  const expected = `${match[1]}${match[2] ? `.${match[2].slice(1).padEnd(3, '0')}` : '.000'}Z`;
  return new Date(timestamp).toISOString() === expected;
};
const isHttpUrl = value => { try { const u = new URL(value); return u.protocol === 'https:'; } catch { return false; } };

export function validateRelease(record, expectedCommit) {
  const errors = [];
  if (!record || typeof record !== 'object') return { ok:false, errors:['Release record must be an object'] };
  if (record.schema_version !== 1) fail(errors, 'schema_version must be 1');
  if (record.phase !== 'P6') fail(errors, 'phase must be P6');
  if (record.status !== 'VERIFIED') fail(errors, 'release status must be VERIFIED');
  if (!record.release || !isSha(record.release.commit_sha)) fail(errors, 'release.commit_sha must be a full 40-character commit SHA');
  if (typeof record.release?.version !== 'string' || !record.release.version.trim() || record.release.version === 'UNASSIGNED') fail(errors, 'release.version must be assigned before verification');
  if (!isSha(expectedCommit)) fail(errors, 'an exact expected CI/release commit SHA is required');
  else if (record.release?.commit_sha !== expectedCommit) fail(errors, 'release commit does not match the exact CI commit');
  if (!isDigest(record.release?.artifact_digest)) fail(errors, 'release.artifact_digest must be an immutable SHA-256 digest');
  if (typeof record.release?.approver !== 'string' || !record.release.approver.trim()) fail(errors, 'release.approver is required');
  if (!isUtc(record.release?.approval_timestamp_utc)) fail(errors, 'release approval timestamp must be UTC ISO-8601');
  if (record.release?.environment !== 'staging') fail(errors, 'release environment must be staging');
  if (typeof record.project !== 'string' || !record.project.trim() || record.project === 'TARGET_PROJECT_MUST_BE_CONFIGURED') fail(errors, 'a configured target project is required');
  for (const gate of REQUIRED_GATES) {
    const item = record.gates?.[gate];
    if (!item || item.status !== 'PASS') { fail(errors, `gate ${gate} must be PASS`); continue; }
    if (!isHttpUrl(item.evidence_url)) fail(errors, `gate ${gate} requires an HTTPS evidence URL`);
    if (typeof item.owner !== 'string' || !item.owner.trim()) fail(errors, `gate ${gate} requires an owner`);
    if (!isUtc(item.verified_at_utc)) fail(errors, `gate ${gate} requires a UTC verification timestamp`);
  }
  if (record.deployment?.environment !== 'staging') fail(errors, 'P6 verification contract must target staging; production is a separate controlled action');
  if (typeof record.deployment?.performed !== 'boolean') fail(errors, 'deployment.performed must be an explicit boolean');
  if (record.deployment?.performed !== true) fail(errors, 'a staging deployment must be performed before P6 can be VERIFIED');
  if (typeof record.production_authorization?.approved !== 'boolean') fail(errors, 'production_authorization.approved must be an explicit boolean');
  if (record.deployment?.performed === true) {
    if (record.deployment.commit_sha !== record.release?.commit_sha) fail(errors, 'deployed commit must equal the verified release commit');
    if (record.deployment.artifact_digest !== record.release?.artifact_digest) fail(errors, 'deployed artifact digest must equal the verified artifact digest');
    if (!isUtc(record.deployment.deployed_at_utc)) fail(errors, 'staging deployment timestamp must be UTC ISO-8601');
    if (!isHttpUrl(record.deployment.health_check_url)) fail(errors, 'staging health check requires an HTTPS URL');
    if (typeof record.deployment.rollback_reference !== 'string' || !record.deployment.rollback_reference.trim()) fail(errors, 'staging deployment requires a rollback reference');
  }
  if (record.production_authorization?.approved === true) {
    if (typeof record.production_authorization.approver !== 'string' || !record.production_authorization.approver.trim()) fail(errors, 'production approval requires a named approver');
    if (!isUtc(record.production_authorization.approved_at_utc)) fail(errors, 'production approval timestamp must be UTC ISO-8601');
    if (!isHttpUrl(record.production_authorization.change_record_url)) fail(errors, 'production approval requires an HTTPS change record');
  }
  if (record.policy?.require_exact_commit !== true) fail(errors, 'policy must require exact commit identity');
  if (record.policy?.require_immutable_artifact_digest !== true) fail(errors, 'policy must require an immutable artifact digest');
  if (record.policy?.production_deployment_requires_separate_approval !== true) fail(errors, 'policy must require separate production approval');
  if (record.policy?.never_run_live_deployment_from_validation_workflow !== true) fail(errors, 'live deployment must remain outside the validation workflow');
  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const file = process.argv[2] ?? 'ops/p6/release-contract.json';
  const expectedCommit = process.env.GITHUB_SHA ?? process.env.RELEASE_COMMIT_SHA ?? '';
  let record;
  try { record = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { console.error(`Cannot read release contract: ${error.message}`); process.exit(2); }
  const result = validateRelease(record, expectedCommit);
  if (!result.ok) {
    console.error('P6 RELEASE GATE: BLOCKED');
    for (const error of result.errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log('P6 RELEASE GATE: VERIFIED (staging evidence only; production deployment is not performed)');
}
