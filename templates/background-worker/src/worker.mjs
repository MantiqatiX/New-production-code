function abortableDelay(milliseconds, signal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener("abort", finish, { once: true });
  });
}

function validateOptions({ queue, handler, signal, concurrency, maxAttempts, baseBackoffMs, pollIntervalMs }) {
  if (!queue || typeof queue.reserve !== "function" || typeof queue.ack !== "function" ||
      typeof queue.retry !== "function" || typeof queue.deadLetter !== "function") {
    throw new TypeError("queue must implement reserve, ack, retry and deadLetter");
  }
  if (typeof handler !== "function") throw new TypeError("handler is required");
  if (!signal || typeof signal.addEventListener !== "function") {
    throw new TypeError("an AbortSignal is required for graceful shutdown");
  }
  for (const [name, value] of Object.entries({ concurrency, maxAttempts, baseBackoffMs, pollIntervalMs })) {
    if (!Number.isInteger(value) || value < (name === "baseBackoffMs" || name === "pollIntervalMs" ? 0 : 1)) {
      throw new TypeError(`${name} has an invalid value`);
    }
  }
}

/**
 * Queue adapter contract:
 * - reserve({signal}) atomically leases one job or returns null; it must honor abort.
 * - ack(id) acknowledges only the currently leased job.
 * - retry(id, {attempt, delayMs}) releases the lease and schedules a bounded retry.
 * - deadLetter(id, {attempt, reason}) durably moves a terminal job to a monitored DLQ.
 *
 * The adapter must use durable shared storage and lease/claim semantics in production.
 * This runner deliberately does not ship an in-memory production queue.
 */
export async function runWorker({
  queue,
  handler,
  signal,
  concurrency = 1,
  maxAttempts = 5,
  baseBackoffMs = 250,
  pollIntervalMs = 100,
  logger = { info() {}, warn() {}, error() {} },
}) {
  validateOptions({ queue, handler, signal, concurrency, maxAttempts, baseBackoffMs, pollIntervalMs });

  async function processJob(job) {
    if (!job || typeof job.id !== "string" || job.id.length === 0 ||
        !Number.isInteger(job.attempt) || job.attempt < 1) {
      throw new TypeError("queue returned an invalid job envelope");
    }
    try {
      await handler(job.payload, { jobId: job.id, attempt: job.attempt });
      await queue.ack(job.id);
      logger.info({ event: "job_completed", jobId: job.id, attempt: job.attempt });
    } catch (error) {
      const safeReason = error?.name || "Error";
      if (job.attempt >= maxAttempts) {
        await queue.deadLetter(job.id, { attempt: job.attempt, reason: safeReason });
        logger.error({ event: "job_dead_lettered", jobId: job.id, attempt: job.attempt, reason: safeReason });
      } else {
        const delayMs = baseBackoffMs * (2 ** (job.attempt - 1));
        await queue.retry(job.id, { attempt: job.attempt, delayMs });
        logger.warn({ event: "job_retry_scheduled", jobId: job.id, attempt: job.attempt, delayMs, reason: safeReason });
      }
    }
  }

  async function workerLoop() {
    while (!signal.aborted) {
      const job = await queue.reserve({ signal });
      if (signal.aborted) break;
      if (job === null) {
        await abortableDelay(pollIntervalMs, signal);
        continue;
      }
      await processJob(job);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => workerLoop()));
  return { stopped: true };
}
