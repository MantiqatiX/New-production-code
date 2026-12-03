import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_MAX_BODY_BYTES = 256 * 1024;
const DEFAULT_TOLERANCE_SECONDS = 300;

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

async function readRawBody(request, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > maxBytes) {
      const error = new Error("request_body_too_large");
      error.code = "BODY_TOO_LARGE";
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function verifyWebhookSignature({
  rawBody,
  signatureHeader,
  secret,
  now = Date.now(),
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
}) {
  if (!Buffer.isBuffer(rawBody) || typeof secret !== "string" || secret.length === 0) return false;
  if (typeof signatureHeader !== "string") return false;

  const values = signatureHeader.split(",").map((part) => part.trim());
  const timestampValue = values.find((part) => part.startsWith("t="))?.slice(2);
  const timestamp = Number(timestampValue);
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return false;

  const nowSeconds = Math.floor(now / 1000);
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;

  const candidates = values
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3))
    .filter((value) => /^[a-f0-9]{64}$/i.test(value))
    .map((value) => Buffer.from(value, "hex"));
  if (candidates.length === 0) return false;

  const expected = createHmac("sha256", secret)
    .update(String(timestamp))
    .update(".")
    .update(rawBody)
    .digest();

  return candidates.some((candidate) =>
    candidate.length === expected.length && timingSafeEqual(candidate, expected)
  );
}

/**
 * eventStore contract:
 * - claim(eventId): atomically return "claimed", "completed", or "in_progress".
 * - complete(eventId): durably mark processing as complete.
 * - release(eventId): release a failed claim so provider retries can be processed.
 *
 * Production adapters must implement these operations transactionally in durable
 * shared storage. An in-memory Map is suitable only for tests or a single-process demo.
 */
export function createWebhookHandler({
  secret,
  eventStore,
  processEvent,
  now = Date.now,
  maxBodyBytes = DEFAULT_MAX_BODY_BYTES,
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
  logger = { error() {} },
}) {
  if (!secret || !eventStore || typeof eventStore.claim !== "function" ||
      typeof eventStore.complete !== "function" || typeof eventStore.release !== "function" ||
      typeof processEvent !== "function") {
    throw new TypeError("secret, eventStore and processEvent are required");
  }
  if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 1) {
    throw new TypeError("maxBodyBytes must be a positive integer");
  }

  return async function handleWebhook(request, response) {
    if (request.method !== "POST") {
      response.setHeader("allow", "POST");
      sendJson(response, 405, { error: "method_not_allowed" });
      request.resume();
      return;
    }

    const contentType = String(request.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      sendJson(response, 415, { error: "unsupported_media_type" });
      request.resume();
      return;
    }

    let rawBody;
    try {
      rawBody = await readRawBody(request, maxBodyBytes);
    } catch (error) {
      sendJson(response, error?.code === "BODY_TOO_LARGE" ? 413 : 400, {
        error: error?.code === "BODY_TOO_LARGE" ? "payload_too_large" : "invalid_request",
      });
      return;
    }

    if (!verifyWebhookSignature({
      rawBody,
      signatureHeader: request.headers["x-example-signature"],
      secret,
      now: now(),
      toleranceSeconds,
    })) {
      sendJson(response, 401, { error: "invalid_signature" });
      return;
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString("utf8"));
    } catch {
      sendJson(response, 400, { error: "invalid_json" });
      return;
    }

    if (!event || typeof event !== "object" || Array.isArray(event) ||
        typeof event.id !== "string" || event.id.length < 1 || event.id.length > 200 ||
        typeof event.type !== "string" || event.type.length < 1 || event.type.length > 160) {
      sendJson(response, 400, { error: "invalid_event" });
      return;
    }

    let claim;
    try {
      claim = await eventStore.claim(event.id);
    } catch {
      sendJson(response, 503, { error: "event_store_unavailable" });
      return;
    }

    if (claim === "completed") {
      sendJson(response, 200, { status: "duplicate" });
      return;
    }
    if (claim === "in_progress") {
      response.setHeader("retry-after", "2");
      sendJson(response, 503, { error: "event_in_progress" });
      return;
    }
    if (claim !== "claimed") {
      sendJson(response, 503, { error: "event_store_unavailable" });
      return;
    }

    try {
      await processEvent(event);
      await eventStore.complete(event.id);
      sendJson(response, 202, { status: "accepted", eventId: event.id });
    } catch (error) {
      try {
        await eventStore.release(event.id);
      } catch {
        logger.error({ event: "webhook_claim_release_failed", eventId: event.id });
      }
      logger.error({
        event: "webhook_processing_failed",
        eventId: event.id,
        errorName: error?.name || "Error",
      });
      sendJson(response, 500, { error: "processing_failed" });
    }
  };
}
