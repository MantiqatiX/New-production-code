import test from 'node:test';
import assert from 'node:assert/strict';
import { REQUIRED_GATES, validateRelease } from './p6-release-check.mjs';

const sha = 'a'.repeat(40);
const digest = 'b'.repeat(64);
const now = '2026-12-04T00:00:00Z';
function validRecord() {
  return {
    phase:'P6', status:'VERIFIED',
    release:{commit_sha:sha,artifact_digest:digest,approver:'Release owner',approval_timestamp_utc:now},
    gates:Object.fromEntries(REQUIRED_GATES.map(g=>[g,{status:'PASS',evidence_url:'https://ci.example.test/evidence/'+g,owner:'QA',verified_at_utc:now}])),
    production_authorization:{approved:false},
    deployment:{performed:true,environment:'staging',commit_sha:sha,artifact_digest:digest,deployed_at_utc:now,health_check_url:'https://staging.example.test/health'},
    policy:{never_run_live_deployment_from_validation_workflow:true},
  };
}

test('safe default contract is blocked until evidence is supplied', () => {
  const result = validateRelease({phase:'P6',status:'NOT_CONFIGURED',gates:{},deployment:{environment:'staging'},policy:{never_run_live_deployment_from_validation_workflow:true}});
  assert.equal(result.ok,false);
  assert.ok(result.errors.length >= REQUIRED_GATES.length);
});

test('complete staging evidence passes for the exact commit', () => {
  assert.deepEqual(validateRelease(validRecord(),sha),{ok:true,errors:[]});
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

test('rejects impossible UTC calendar dates and out-of-range time values', () => {
  const r=validRecord();
  r.release.approval_timestamp_utc='2026-02-31T00:00:00Z';
  r.gates.build.verified_at_utc='2026-12-04T25:61:61Z';
  const result=validateRelease(r,sha);
  assert.ok(result.errors.some(e=>e.includes('release approval timestamp')));
  assert.ok(result.errors.some(e=>e.includes('gate build requires a UTC verification timestamp')));
});

test('accepts valid UTC timestamps with fractional seconds', () => {
  const r=validRecord();
  r.release.approval_timestamp_utc='2026-12-04T00:00:00.125Z';
  assert.deepEqual(validateRelease(r,sha),{ok:true,errors:[]});
});
