import { createHash } from "node:crypto";

/**
 * One-time email tokens are random UUID-based secrets. Store only a SHA-256
 * verifier in Sanity; the clear token is returned only once to the email flow.
 */
export function hashOneTimeToken(token: string): string {
  if (
    typeof token !== "string" ||
    token.length < 20 ||
    token.length > 256 ||
    !token.startsWith("token.")
  ) {
    throw new Error("Invalid one-time token");
  }

  return createHash("sha256").update(token, "utf8").digest("hex");
}
