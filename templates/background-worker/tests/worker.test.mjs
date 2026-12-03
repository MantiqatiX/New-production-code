import assert from "node:assert/strict";
import test from "node:test";
import { runWorker } from "../src/worker.mjs";

function createQueue(initialJobs = []) {
  const jobs = [...initialJobs];
  const acknowledged = [];
  const retries = [];
  const deadLetters = [];
  return {
    acknowledged, retries, deadLetters,
    async reserve() { return jobs.shift() ?? null; },
    async ack(id) { acknowledged.push(id); },
    async retry(id, details) {
      retries.push({ id, ...details });
      jobs.push({ id, attempt: details.attempt + 1, payload: { retry: true } });
    },
    async deadLetter(id, details) { deadLetters.push({ id, ...details }); },
    get pending() { return jobs.length; },
  };
}

test("acknowledges successful work and stops cleanly after abort", async () => {
  const controller = new AbortController();
  const queue = createQueue([{ id: "job-1", attempt: 1, payload: { value: 7 } }]);
  const handled = [];
  const run = runWorker({
    queue, signal: controller.signal, pollIntervalMs: 2,
    handler: async (payload, context) => {
      handled.push({ payload, context });
      controller.abort();
    },
  });

  assert.deepEqual(await run, { stopped: true });
  assert.deepEqual(queue.acknowledged, ["job-1"]);
  assert.deepEqual(handled, [{ payload: { value: 7 }, context: { jobId: "job-1", attempt: 1 } }]);
});

test("retries transient failures with bounded exponential backoff", async () => {
  const controller = new AbortController();
  const queue = createQueue([{ id: "job-2", attempt: 1, payload: {} }]);
  const run = runWorker({
    queue, signal: controller.signal, maxAttempts: 3, baseBackoffMs: 25, pollIntervalMs: 2,
    handler: async (_payload, context) => {
      if (context.attempt === 3) controller.abort();
      throw new Error("temporary");
    },
  });

  await run;
  assert.deepEqual(queue.retries, [
    { id: "job-2", attempt: 1, delayMs: 25 },
    { id: "job-2", attempt: 2, delayMs: 50 },
  ]);
  assert.deepEqual(queue.deadLetters, [{ id: "job-2", attempt: 3, reason: "Error" }]);
  assert.deepEqual(queue.acknowledged, []);
});

test("honors concurrency and drains in-flight jobs before shutdown", async () => {
  const controller = new AbortController();
  const queue = createQueue([
    { id: "job-a", attempt: 1, payload: "a" },
    { id: "job-b", attempt: 1, payload: "b" },
  ]);
  let active = 0;
  let peak = 0;
  let started = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });

  const run = runWorker({
    queue, signal: controller.signal, concurrency: 2, pollIntervalMs: 2,
    handler: async () => {
      active += 1;
      started += 1;
      peak = Math.max(peak, active);
      if (started === 2) {
        controller.abort();
        release();
      }
      await gate;
      active -= 1;
    },
  });

  await run;
  assert.equal(peak, 2);
  assert.equal(active, 0);
  assert.deepEqual(queue.acknowledged.sort(), ["job-a", "job-b"]);
});

test("moves a job to the dead-letter queue after the final allowed attempt", async () => {
  const controller = new AbortController();
  const queue = createQueue([{ id: "job-3", attempt: 3, payload: {} }]);
  const run = runWorker({
    queue, signal: controller.signal, maxAttempts: 3, pollIntervalMs: 2,
    handler: async () => { controller.abort(); throw new TypeError("invalid payload"); },
  });

  await run;
  assert.deepEqual(queue.deadLetters, [{ id: "job-3", attempt: 3, reason: "TypeError" }]);
  assert.deepEqual(queue.retries, []);
});

test("stops sibling loops and waits on the queue adapter abort contract after a fatal queue error", async () => {
  const controller = new AbortController();
  let reserveCalls = 0;
  let siblingObservedAbort = false;
  const queue = {
    async reserve({ signal }) {
      reserveCalls += 1;
      if (reserveCalls === 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        throw new Error("queue unavailable");
      }
      return new Promise((_resolve, reject) => {
        if (signal.aborted) {
          siblingObservedAbort = true;
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
          return;
        }
        signal.addEventListener("abort", () => {
          siblingObservedAbort = true;
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });
      });
    },
    async ack() {},
    async retry() {},
    async deadLetter() {},
  };

  await assert.rejects(
    runWorker({ queue, signal: controller.signal, concurrency: 2, handler: async () => {} }),
    /queue unavailable/,
  );
  assert.equal(siblingObservedAbort, true);
});
