import { createHash } from "node:crypto";

/**
 * One-time email tokens are high-entropy opaque secrets from either the custom
 * flow or Auth.js. Store only a SHA-256 verifier in Sanity; never persist the
 * clear token.
 */
export function hashOneTimeToken(token: string): string {
  if (
    typeof token !== "string" ||
    token.length < 20 ||
    token.length > 256
  ) {
    throw new Error("Invalid one-time token");
  }

  return createHash("sha256").update(token, "utf8").digest("hex");
}
