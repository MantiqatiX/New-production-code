import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSubscriptionOrgId } from './resolve-org-id.mjs';

const ORG_A = '20000000-0000-4000-8000-000000000001';
const ORG_B = '20000000-0000-4000-8000-000000000002';

test('keeps the existing subscription tenant when all references agree', () => {
  assert.equal(
    resolveSubscriptionOrgId({
      existingOrgId: ORG_A,
      metadataOrgId: ORG_A,
      checkoutOrgId: ORG_A,
    }),
    ORG_A,
  );
});

test('does not reassign an existing subscription from a conflicting checkout reference', () => {
  assert.throws(
    () =>
      resolveSubscriptionOrgId({
        existingOrgId: ORG_A,
        metadataOrgId: ORG_A,
        checkoutOrgId: ORG_B,
      }),
    /organization references do not match/,
  );
});

test('rejects conflicting Stripe metadata and checkout references for a new subscription', () => {
  assert.throws(
    () =>
      resolveSubscriptionOrgId({
        metadataOrgId: ORG_A,
        checkoutOrgId: ORG_B,
      }),
    /organization references do not match/,
  );
});

test('accepts a single canonical organization reference', () => {
  assert.equal(resolveSubscriptionOrgId({ checkoutOrgId: ORG_A }), ORG_A);
  assert.equal(resolveSubscriptionOrgId({ metadataOrgId: ORG_A }), ORG_A);
});

test('rejects missing or malformed organization references', () => {
  assert.throws(() => resolveSubscriptionOrgId({}), /no trusted organization reference/);
  assert.throws(
    () => resolveSubscriptionOrgId({ checkoutOrgId: 'not-a-uuid' }),
    /invalid organization reference/,
  );
});
