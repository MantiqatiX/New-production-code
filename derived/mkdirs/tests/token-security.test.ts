import assert from "node:assert/strict";
import test from "node:test";
import { hashOneTimeToken } from "../src/lib/token-security";

test("stores a deterministic SHA-256 verifier rather than the raw one-time token", () => {
  const raw = "token.550e8400-e29b-41d4-a716-446655440000";
  const hash = hashOneTimeToken(raw);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, raw);
  assert.equal(hashOneTimeToken(raw), hash);
});

test("rejects malformed or unexpectedly short one-time tokens", () => {
  assert.throws(() => hashOneTimeToken(""));
  assert.throws(() => hashOneTimeToken("short"));
  assert.throws(() => hashOneTimeToken("not-a-token-prefix.550e8400-e29b-41d4-a716-446655440000"));
  assert.throws(() => hashOneTimeToken(`token.${"x".repeat(300)}`));
});
