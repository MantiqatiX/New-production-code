import assert from "node:assert/strict";
import test from "node:test";
import {
  detectSupportedImageType,
  isPublicIpAddress,
  normalizePublicHttpsUrl,
} from "./fetch-public-url.mjs";

test("allows known public IPv4 and IPv6 addresses", () => {
  assert.equal(isPublicIpAddress("8.8.8.8"), true);
  assert.equal(isPublicIpAddress("1.1.1.1"), true);
  assert.equal(isPublicIpAddress("2606:4700:4700::1111"), true);
});

test("blocks private, loopback, link-local, reserved and mapped IPs", () => {
  for (const address of [
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "fe80::1",
    "ff02::1",
  ]) {
    assert.equal(isPublicIpAddress(address), false, address);
  }
});

test("accepts only credential-free public HTTPS URLs", () => {
  assert.equal(
    normalizePublicHttpsUrl("https://example.com/path?q=1#fragment").toString(),
    "https://example.com/path?q=1",
  );
  for (const url of [
    "http://example.com",
    "file:///etc/passwd",
    "https://localhost",
    "https://service.internal",
    "https://127.0.0.1",
    "https://169.254.169.254/latest/meta-data",
    "https://user:pass@example.com",
  ]) {
    assert.throws(() => normalizePublicHttpsUrl(url), undefined, url);
  }
});

test("recognizes only supported image signatures", () => {
  assert.equal(
    detectSupportedImageType(Buffer.from([0xff, 0xd8, 0xff, 0x00])),
    "image/jpeg",
  );
  assert.equal(
    detectSupportedImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    "image/png",
  );
  assert.equal(
    detectSupportedImageType(Buffer.from("RIFF0000WEBP")),
    "image/webp",
  );
  assert.equal(
    detectSupportedImageType(Buffer.from("0000ftypavif")),
    "image/avif",
  );
  assert.equal(detectSupportedImageType(Buffer.from("<svg>")), null);
});
