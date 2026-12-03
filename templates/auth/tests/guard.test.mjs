import assert from "node:assert/strict";
import test from "node:test";
import { createAuthGuard } from "../src/guard.mjs";

function responseRecorder() {
  return {
    statusCode: null,
    headers: {},
    body: null,
    writeHead(status, headers) { this.statusCode = status; Object.assign(this.headers, headers); },
    end(body) { this.body = body; },
  };
}

function makeGuard(overrides = {}) {
  return createAuthGuard({
    verifySession: async (token) => token === "valid" ? { userId: "user-1", role: "admin" } : null,
    authorizeResource: async ({ userId, resourceId, action }) =>
      userId === "user-1" && resourceId === "business-1" && action === "catalog:read",
    getResourceId: async (request) => request.params?.businessId,
    action: "catalog:read",
    ...overrides,
  });
}

test("missing and malformed bearer credentials fail closed", async () => {
  const guard = makeGuard();
  for (const authorization of [undefined, "Basic abc", "Bearer token with spaces", "Bearer " + "x".repeat(8193)]) {
    const req = { headers: { authorization }, params: { businessId: "business-1" } };
    const res = responseRecorder();
    let nextCalled = false;
    await guard(req, res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(res.headers["www-authenticate"], "Bearer");
    assert.equal(nextCalled, false);
  }
});

test("invalid session is rejected without consulting resource authorization", async () => {
  let authorizeCalls = 0;
  const guard = makeGuard({
    verifySession: async () => null,
    authorizeResource: async () => { authorizeCalls += 1; return true; },
  });
  const res = responseRecorder();
  await guard({ headers: { authorization: "Bearer invalid" }, params: { businessId: "business-1" } }, res, () => {});
  assert.equal(res.statusCode, 401);
  assert.equal(authorizeCalls, 0);
});

test("authorized request receives only verified user identity", async () => {
  let authorizationInput;
  const guard = makeGuard({
    authorizeResource: async (input) => { authorizationInput = input; return true; },
  });
  const req = { headers: { authorization: "Bearer valid", "x-user-id": "attacker", "x-role": "owner" }, params: { businessId: "business-1" } };
  const res = responseRecorder();
  let nextCalled = false;
  await guard(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, null);
  assert.deepEqual(req.auth, { userId: "user-1" });
  assert.deepEqual(authorizationInput, { userId: "user-1", resourceId: "business-1", action: "catalog:read" });
  assert.equal(Object.isFrozen(req.auth), true);
});

test("cross-resource access is denied by the server-side permission adapter", async () => {
  const guard = makeGuard({ authorizeResource: async () => false });
  const res = responseRecorder();
  await guard({ headers: { authorization: "Bearer valid" }, params: { businessId: "another-business" } }, res, () => {});
  assert.equal(res.statusCode, 403);
  assert.deepEqual(JSON.parse(res.body), { error: "forbidden" });
});

test("provider or authorization outages fail closed with service errors", async () => {
  const authOutage = makeGuard({ verifySession: async () => { throw new Error("provider unavailable"); } });
  const authResponse = responseRecorder();
  await authOutage({ headers: { authorization: "Bearer valid" }, params: { businessId: "business-1" } }, authResponse, () => {});
  assert.equal(authResponse.statusCode, 503);

  const policyOutage = makeGuard({ authorizeResource: async () => { throw new Error("database unavailable"); } });
  const policyResponse = responseRecorder();
  await policyOutage({ headers: { authorization: "Bearer valid" }, params: { businessId: "business-1" } }, policyResponse, () => {});
  assert.equal(policyResponse.statusCode, 503);
});

test("invalid resource identifiers are rejected before permission lookup", async () => {
  let authorizeCalls = 0;
  const guard = makeGuard({ authorizeResource: async () => { authorizeCalls += 1; return true; } });
  const res = responseRecorder();
  await guard({ headers: { authorization: "Bearer valid" }, params: { businessId: "" } }, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal(authorizeCalls, 0);
});
