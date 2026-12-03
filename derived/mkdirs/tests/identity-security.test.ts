import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeAccountEmail,
  userDocumentIdForEmail,
  accountDocumentIdForProvider,
} from "../src/lib/identity-security";

test("normalizes account email by trimming and lowercasing", () => {
  assert.equal(normalizeAccountEmail("  Alice.Example@Example.COM "), "alice.example@example.com");
});

test("uses one stable opaque Sanity document ID for email case variants", () => {
  const first = userDocumentIdForEmail("Alice@example.com");
  const second = userDocumentIdForEmail(" alice@EXAMPLE.com ");
  assert.equal(first, second);
  assert.match(first, /^user\.[a-f0-9]{64}$/);
  assert.ok(!first.toLowerCase().includes("alice"));
});

test("rejects malformed or overlong email identifiers", () => {
  assert.throws(() => normalizeAccountEmail(""));
  assert.throws(() => normalizeAccountEmail("not-an-email"));
  assert.throws(() => normalizeAccountEmail(`${"a".repeat(250)}@example.com`));
});

test("uses stable opaque IDs for OAuth provider account links", () => {
  const first = accountDocumentIdForProvider("Google", "provider-account-123");
  const second = accountDocumentIdForProvider("google", "provider-account-123");
  assert.equal(first, second);
  assert.match(first, /^account\.[a-f0-9]{64}$/);
  assert.ok(!first.includes("provider-account-123"));
});

test("rejects invalid OAuth account identifiers", () => {
  assert.throws(() => accountDocumentIdForProvider("", "id"));
  assert.throws(() => accountDocumentIdForProvider("google", ""));
  assert.throws(() => accountDocumentIdForProvider("x".repeat(65), "id"));
});
