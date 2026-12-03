import { createHash } from "node:crypto";

export function rateLimitBucketId(scope, subject, windowStartMs) {
  if (typeof scope !== "string" || !/^[a-z0-9_-]{1,40}$/.test(scope)) {
    throw new Error("Invalid rate-limit scope");
  }
  if (
    typeof subject !== "string" ||
    !subject ||
    subject.length > 512 ||
    !Number.isSafeInteger(windowStartMs) ||
    windowStartMs < 0
  ) {
    throw new Error("Invalid rate-limit subject or window");
  }

  const digest = createHash("sha256")
    .update(`${scope}:${subject}:${windowStartMs}`, "utf8")
    .digest("hex");
  return `rate.${digest}`;
}
