# Background Worker Template

This folder contains an executable, provider-neutral Node.js worker runner with no third-party runtime dependencies.

## Included implementation

- `src/worker.mjs` runs a configurable number of concurrent loops.
- The queue adapter must atomically lease jobs and honor the worker's AbortSignal.
- Successful jobs are acknowledged.
- Failed jobs are retried with bounded exponential delay until `maxAttempts`.
- Terminal failures are moved to a dead-letter queue.
- SIGTERM/SIGINT handlers are intentionally left to the host application; abort the supplied controller and the runner stops claiming new jobs while draining in-flight handlers.
- Logs contain job ID, attempt and error class only, not job payloads or error messages.

## Queue adapter contract

Implement `reserve({ signal })`, `ack(id)`, `retry(id, { attempt, delayMs })` and `deadLetter(id, { attempt, reason })` using durable shared storage. `reserve` must provide atomic claim/lease semantics across worker instances, and its lease must be renewed or bounded for long-running jobs. `retry` and `deadLetter` must be durable and idempotent.

No in-memory production queue is included. The test queue is an isolated fixture only.

## Run tests

```bash
node --test tests/*.test.mjs
```

## Production requirements

- Make handlers idempotent and use database constraints/transactions for externally visible effects.
- Set explicit job timeouts, lease renewal, cancellation and payload-size limits.
- Add jitter to retry schedules in the production adapter to avoid synchronized retries.
- Monitor queue depth, oldest-job age, retry rate, dead-letter count, processing latency and worker saturation.
- Define manual replay, cancellation, poison-message and graceful shutdown procedures.
- Never log credentials, tokens or sensitive job payloads.
