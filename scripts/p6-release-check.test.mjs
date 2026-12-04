import test from 'node:test';
import assert from 'node:assert/strict';
import { REQUIRED_GATES, validateRelease } from './p6-release-check.mjs';

const sha = 'a'.repeat(40);
const digest = 'b'.repeat(64);
const now = '2026-12-04T00:00:00Z';
function validRecord() {
  return {
    schema_version:1, phase:'P6', status:'VERIFIED', project:'MantiqatiX staging',
    release:{version:'2026.12.04-rc1',commit_sha:sha,artifact_digest:digest,approver:'Release owner',approval_timestamp_utc:now,environment:'staging'},
    gates:Object.fromEntries(REQUIRED_GATES.map(g=>[g,{status:'PASS',evidence_url:'https://ci.example.test/evidence/'+g,owner:'QA',verified_at_utc:now}])),
    production_authorization:{approved:false},
    deployment:{performed:true,environment:'staging',commit_sha:sha,artifact_digest:digest,deployed_at_utc:now,health_check_url:'https://staging.example.test/health',rollback_reference:'release-previous-sha'},
    policy:{require_exact_commit:true,require_immutable_artifact_digest:true,production_deployment_requires_separate_approval:true,never_run_live_deployment_from_validation_workflow:true},
  };
}

test('safe default contract is blocked until evidence is supplied', () => {
  const result = validateRelease({phase:'P6',status:'NOT_CONFIGURED',gates:{},deployment:{environment:'staging'},policy:{never_run_live_deployment_from_validation_workflow:true}},sha);
  assert.equal(result.ok,false);
  assert.ok(result.errors.length >= REQUIRED_GATES.length);
});

test('complete staging evidence passes for the exact commit', () => {
  assert.deepEqual(validateRelease(validRecord(),sha),{ok:true,errors:[]});
});

test('rejects missing exact commit context', () => {
  const result=validateRelease(validRecord());
  assert.ok(result.errors.some(e=>e.includes('exact expected CI/release commit')));
});

test('rejects evidence for a different commit', () => {
  const result=validateRelease(validRecord(),'c'.repeat(40));
  assert.ok(result.errors.some(e=>e.includes('exact CI commit')));
});

test('rejects missing evidence, non-HTTPS evidence, and missing ownership', () => {
  const r=validRecord(); r.gates.mobile.evidence_url='http://unsafe.test'; r.gates.performance.owner='';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('HTTPS evidence')));
  assert.ok(result.errors.some(e=>e.includes('requires an owner')));
});

test('rejects mutable or mismatched deployed artifacts', () => {
  const r=validRecord(); r.release.artifact_digest='latest'; r.deployment.artifact_digest='c'.repeat(64);
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('immutable SHA-256')));
  assert.ok(result.errors.some(e=>e.includes('artifact digest must equal')));
});

test('production authorization is separate and requires auditable approval', () => {
  const r=validRecord(); r.production_authorization={approved:true,approver:'',approved_at_utc:'',change_record_url:''};
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('production approval requires a named approver')));
  assert.ok(result.errors.some(e=>e.includes('production approval timestamp')));
  assert.ok(result.errors.some(e=>e.includes('change record')));
});

test('does not allow the verification contract to perform a production deployment', () => {
  const r=validRecord(); r.deployment.environment='production';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('target staging')));
});

test('rejects missing rollback reference for a staging deployment', () => {
  const r=validRecord(); r.deployment.rollback_reference='';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('rollback reference')));
});

test('requires every release policy invariant to be enabled', () => {
  const r=validRecord(); r.policy.require_exact_commit=false; r.policy.require_immutable_artifact_digest=false; r.policy.production_deployment_requires_separate_approval=false;
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('exact commit identity')));
  assert.ok(result.errors.some(e=>e.includes('immutable artifact digest')));
  assert.ok(result.errors.some(e=>e.includes('separate production approval')));
});

test('rejects unconfigured target project and non-staging release identity', () => {
  const r=validRecord(); r.project='TARGET_PROJECT_MUST_BE_CONFIGURED'; r.release.environment='production';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('configured target project')));
  assert.ok(result.errors.some(e=>e.includes('release environment must be staging')));
});

test('rejects impossible UTC calendar dates and out-of-range time values', () => {
  const r=validRecord();
  r.release.approval_timestamp_utc='2026-02-31T00:00:00Z';
  r.gates.build.verified_at_utc='2026-12-04T25:61:61Z';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('release approval timestamp')));
  assert.ok(result.errors.some(e=>e.includes('gate build requires a UTC verification timestamp')));
});


test('rejects unassigned release version and unsupported schema version', () => {
  const r=validRecord(); r.release.version='UNASSIGNED'; r.schema_version=2;
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('release.version must be assigned')));
  assert.ok(result.errors.some(e=>e.includes('schema_version must be 1')));
});

test('requires a real staging deployment before marking P6 VERIFIED', () => {
  const r=validRecord(); r.deployment.performed=false;
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('staging deployment must be performed')));
});

test('rejects non-boolean deployment and production authorization flags', () => {
  const r=validRecord(); r.deployment.performed='true'; r.production_authorization.approved='false';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('deployment.performed must be an explicit boolean')));
  assert.ok(result.errors.some(e=>e.includes('production_authorization.approved must be an explicit boolean')));
});

test('malformed gate ownership is rejected without throwing', () => {
  const r=validRecord(); r.gates.build.owner=42;
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('gate build requires an owner')));
});

test('accepts valid UTC timestamps with fractional seconds', () => {
  const r=validRecord();
  r.release.approval_timestamp_utc='2026-12-04T00:00:00.125Z';
  assert.deepEqual(validateRelease(r,sha),{ok:true,errors:[]});
});
