import { createHash } from "node:crypto";

export function normalizeAccountEmail(email: string): string {
  if (typeof email !== "string") {
    throw new Error("Email must be a string");
  }

  const normalized = email.trim().toLowerCase();
  if (
    normalized.length < 3 ||
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    throw new Error("Invalid email address");
  }

  return normalized;
}

/**
 * A deterministic, non-reversible Sanity document ID prevents concurrent
 * password and OAuth registration paths from creating two new users for the
 * same normalized email. Existing legacy IDs are still resolved by email.
 */
export function userDocumentIdForEmail(email: string): string {
  const normalized = normalizeAccountEmail(email);
  const digest = createHash("sha256").update(normalized, "utf8").digest("hex");
  return `user.${digest}`;
}

export function accountDocumentIdForProvider(
  provider: string,
  providerAccountId: string,
): string {
  const normalizedProvider = provider.trim().toLowerCase();
  const normalizedAccountId = providerAccountId.trim();

  if (
    !normalizedProvider ||
    normalizedProvider.length > 64 ||
    !normalizedAccountId ||
    normalizedAccountId.length > 256
  ) {
    throw new Error("Invalid OAuth account identity");
  }

  const digest = createHash("sha256")
    .update(`${normalizedProvider}:${normalizedAccountId}`, "utf8")
    .digest("hex");
  return `account.${digest}`;
}
