import assert from "node:assert/strict";
import test from "node:test";
import { canPublishMkdirsItem } from "../src/lib/workflow-security.mjs";

test("requires moderator approval for a free listing", () => {
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "free", paid: false, freePlanStatus: "approved" }),
    true,
  );
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "free", paid: false, freePlanStatus: "pending" }),
    false,
  );
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "free", paid: false, freePlanStatus: "rejected" }),
    false,
  );
});

test("requires both settled payment and success state for PRO", () => {
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "pro", paid: true, proPlanStatus: "success" }),
    true,
  );
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "pro", paid: false, proPlanStatus: "success" }),
    false,
  );
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "pro", paid: true, proPlanStatus: "pending" }),
    false,
  );
});

test("requires both settled payment and success state for SPONSOR", () => {
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "sponsor", paid: true, sponsorPlanStatus: "success" }),
    true,
  );
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "sponsor", paid: false, sponsorPlanStatus: "success" }),
    false,
  );
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "sponsor", paid: true, sponsorPlanStatus: "pending" }),
    false,
  );
});

test("fails closed for missing, invalid or inconsistent plan data", () => {
  assert.equal(canPublishMkdirsItem(null), false);
  assert.equal(canPublishMkdirsItem(undefined), false);
  assert.equal(canPublishMkdirsItem({ pricePlan: "unknown", paid: true }), false);
  assert.equal(
    canPublishMkdirsItem({ pricePlan: "free", paid: true, freePlanStatus: "approved" }),
    false,
  );
});
