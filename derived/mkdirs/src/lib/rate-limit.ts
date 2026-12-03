import { createHash } from "node:crypto";
import { sanityClient } from "@/sanity/lib/client";
import { rateLimitBucketId } from "@/lib/rate-limit-key.mjs";

type HeaderReader = {
  get(name: string): string | null;
};

export type RateLimitResult = {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
};

type RateLimitOptions = {
  scope: string;
  identifier: string;
  limit: number;
  windowMs: number;
  headers?: HeaderReader;
};

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}


/**
 * Stores only a hash of the subject. Sanity increment patches are atomic, so
 * concurrent application instances share the same persistent counter.
 */
async function consumeSubjectBucket(input: {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  nowMs: number;
}): Promise<RateLimitResult> {
  const windowStartMs = Math.floor(input.nowMs / input.windowMs) * input.windowMs;
  const windowEndMs = windowStartMs + input.windowMs;
  const subjectHash = sha256(input.subject);
  const bucketId = rateLimitBucketId(input.scope, subjectHash, windowStartMs);

  await sanityClient.createIfNotExists({
    _id: bucketId,
    _type: "rateLimitBucket",
    scope: input.scope,
    subjectHash,
    windowStart: new Date(windowStartMs).toISOString(),
    expiresAt: new Date(windowEndMs + input.windowMs).toISOString(),
    count: 0,
  });

  const updated = await sanityClient
    .patch(bucketId)
    .setIfMissing({ count: 0 })
    .inc({ count: 1 })
    .commit();

  const count = Number(updated.count);
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new Error("Rate-limit counter returned an invalid value");
  }

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowEndMs - input.nowMs) / 1000),
  );

  return {
    allowed: count <= input.limit,
    count,
    limit: input.limit,
    remaining: Math.max(0, input.limit - count),
    resetAt: new Date(windowEndMs).toISOString(),
    retryAfterSeconds,
  };
}

/**
 * Applies an identifier bucket and, when configured, a second trusted IP
 * bucket. RATE_LIMIT_TRUSTED_IP_HEADER must name a single-valued header that
 * the hosting proxy overwrites. Comma-separated or ambiguous values are ignored.
 */
export async function enforceRateLimit(
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  if (
    !Number.isSafeInteger(options.limit) ||
    options.limit < 1 ||
    options.limit > 100_000 ||
    !Number.isSafeInteger(options.windowMs) ||
    options.windowMs < 1_000 ||
    options.windowMs > 86_400_000
  ) {
    throw new Error("Invalid rate-limit policy");
  }

  const identifier = options.identifier.trim().toLowerCase();
  if (!identifier || identifier.length > 512) {
    throw new Error("Invalid rate-limit identifier");
  }

  const nowMs = Date.now();
  const buckets: Array<{ scope: string; subject: string }> = [
    { scope: options.scope, subject: `identifier:${identifier}` },
  ];

  const configuredHeader = process.env.RATE_LIMIT_TRUSTED_IP_HEADER
    ?.trim()
    .toLowerCase();

  if (process.env.NODE_ENV === "production" && !configuredHeader) {
    throw new Error("A trusted client-IP header must be configured for production rate limiting");
  }

  if (configuredHeader) {
    if (!/^[a-z0-9-]{1,64}$/.test(configuredHeader) || !options.headers) {
      throw new Error("Trusted client-IP header is invalid or unavailable");
    }

    const ip = options.headers.get(configuredHeader)?.trim();
    if (!ip || ip.length > 128 || ip.includes(",")) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("Trusted proxy did not provide a single-valued client IP");
      }
    } else {
      buckets.push({
        scope: `${options.scope}-ip`,
        subject: `ip:${ip}`,
      });
    }
  }

  const results = await Promise.all(
    buckets.map((bucket) =>
      consumeSubjectBucket({
        ...bucket,
        limit: options.limit,
        windowMs: options.windowMs,
        nowMs,
      }),
    ),
  );

  return {
    allowed: results.every((result) => result.allowed),
    count: Math.max(...results.map((result) => result.count)),
    limit: options.limit,
    remaining: Math.min(...results.map((result) => result.remaining)),
    resetAt: results.map((result) => result.resetAt).sort().at(-1)!,
    retryAfterSeconds: Math.max(
      ...results.map((result) => result.retryAfterSeconds),
    ),
  };
}
