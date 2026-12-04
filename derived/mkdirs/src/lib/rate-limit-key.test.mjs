import assert from "node:assert/strict";
import test from "node:test";
import { rateLimitBucketId } from "./rate-limit-key.mjs";

test("rate-limit IDs are deterministic for the same scope, subject and window", () => {
  const first = rateLimitBucketId("login", "sha256:abc123", 1_800_000);
  const second = rateLimitBucketId("login", "sha256:abc123", 1_800_000);
  assert.equal(first, second);
  assert.match(first, /^rate\.[a-f0-9]{64}$/);
});

test("different subjects, scopes or windows use separate buckets", () => {
  const base = rateLimitBucketId("login", "subject-a", 1_800_000);
  assert.notEqual(base, rateLimitBucketId("login", "subject-b", 1_800_000));
  assert.notEqual(base, rateLimitBucketId("register", "subject-a", 1_800_000));
  assert.notEqual(base, rateLimitBucketId("login", "subject-a", 3_600_000));
});

test("bucket IDs never expose an email address or IP address", () => {
  const email = "private.user@example.com";
  const ip = "203.0.113.25";
  const emailId = rateLimitBucketId("login", email, 1_800_000);
  const ipId = rateLimitBucketId("login-ip", ip, 1_800_000);

  assert.ok(!emailId.includes(email));
  assert.ok(!ipId.includes(ip));
  assert.match(emailId, /^rate\.[a-f0-9]{64}$/);
  assert.match(ipId, /^rate\.[a-f0-9]{64}$/);
});

test("rejects malformed scopes, subjects and time windows", () => {
  assert.throws(() => rateLimitBucketId("Invalid Scope", "subject", 1));
  assert.throws(() => rateLimitBucketId("login", "", 1));
  assert.throws(() => rateLimitBucketId("login", "x".repeat(513), 1));
  assert.throws(() => rateLimitBucketId("login", "subject", -1));
  assert.throws(() => rateLimitBucketId("login", "subject", 1.5));
});
