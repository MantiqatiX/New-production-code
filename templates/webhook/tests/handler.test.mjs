import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import http from "node:http";
import test from "node:test";
import { createWebhookHandler, verifyWebhookSignature } from "../src/handler.mjs";

const secret = "test-only-secret";
const fixedNow = 1_800_000_000_000;

function sign(rawBody, timestamp = Math.floor(fixedNow / 1000)) {
  const digest = createHmac("sha256", secret)
    .update(String(timestamp))
    .update(".")
    .update(rawBody)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
  }
}

function createStore() {
  const states = new Map();
  return {
    states,
    async claim(id) {
      const current = states.get(id);
      if (current === "completed") return "completed";
      if (current === "claimed") return "in_progress";
      states.set(id, "claimed");
      return "claimed";
    },
    async complete(id) { states.set(id, "completed"); },
    async release(id) { states.delete(id); },
  };
}

function request(url, rawBody, signature = sign(rawBody), headers = {}) {
  return fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-example-signature": signature,
      ...headers,
    },
    body: rawBody,
  });
}

test("accepts a valid signed event and durably marks its ID complete", async () => {
  const store = createStore();
  const processed = [];
  const handler = createWebhookHandler({
    secret, eventStore: store, now: () => fixedNow,
    processEvent: async (event) => processed.push(event.id),
  });
  const raw = Buffer.from(JSON.stringify({ id: "evt_1", type: "invoice.paid" }));

  await withServer(handler, async (url) => {
    const response = await request(url, raw);
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { status: "accepted", eventId: "evt_1" });
  });
  assert.deepEqual(processed, ["evt_1"]);
  assert.equal(store.states.get("evt_1"), "completed");
});

test("rejects tampered, missing and expired signatures before processing", async () => {
  const store = createStore();
  let processed = 0;
  const handler = createWebhookHandler({
    secret, eventStore: store, now: () => fixedNow,
    processEvent: async () => { processed += 1; },
  });
  const raw = Buffer.from(JSON.stringify({ id: "evt_2", type: "test" }));
  const tampered = sign(raw).replace(/v1=./, "v1=0");

  await withServer(handler, async (url) => {
    assert.equal((await request(url, raw, tampered)).status, 401);
    assert.equal((await request(url, raw, "")).status, 401);
    assert.equal((await request(url, raw, sign(raw, Math.floor(fixedNow / 1000) - 900))).status, 401);
  });
  assert.equal(processed, 0);
});

test("returns duplicate without repeating completed side effects", async () => {
  const store = createStore();
  let processed = 0;
  const handler = createWebhookHandler({
    secret, eventStore: store, now: () => fixedNow,
    processEvent: async () => { processed += 1; },
  });
  const raw = Buffer.from(JSON.stringify({ id: "evt_3", type: "test" }));

  await withServer(handler, async (url) => {
    assert.equal((await request(url, raw)).status, 202);
    const duplicate = await request(url, raw);
    assert.equal(duplicate.status, 200);
    assert.deepEqual(await duplicate.json(), { status: "duplicate" });
  });
  assert.equal(processed, 1);
});

test("releases a failed claim so the provider retry can succeed", async () => {
  const store = createStore();
  let attempts = 0;
  const handler = createWebhookHandler({
    secret, eventStore: store, now: () => fixedNow,
    processEvent: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("temporary downstream failure");
    },
  });
  const raw = Buffer.from(JSON.stringify({ id: "evt_4", type: "test" }));

  await withServer(handler, async (url) => {
    assert.equal((await request(url, raw)).status, 500);
    assert.equal((await request(url, raw)).status, 202);
  });
  assert.equal(attempts, 2);
  assert.equal(store.states.get("evt_4"), "completed");
});

test("enforces method, content type, JSON and body-size boundaries", async () => {
  const handler = createWebhookHandler({
    secret, eventStore: createStore(), now: () => fixedNow, maxBodyBytes: 32,
    processEvent: async () => {},
  });

  await withServer(handler, async (url) => {
    assert.equal((await fetch(url)).status, 405);
    assert.equal((await fetch(url, { method: "POST", body: "x" })).status, 415);
    const large = Buffer.alloc(33, 0x61);
    assert.equal((await request(url, large)).status, 413);
    const invalidJson = Buffer.from("{");
    assert.equal((await request(url, invalidJson)).status, 400);
  });
});
