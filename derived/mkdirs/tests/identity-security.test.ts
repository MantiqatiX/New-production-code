import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeAccountEmail,
  userDocumentIdForEmail,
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
