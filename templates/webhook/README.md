# Webhook Consumer Template

This folder contains an executable, provider-neutral Node.js webhook handler with no third-party runtime dependencies.

## Included implementation

- `src/handler.mjs` reads the raw request body with a hard size limit.
- It verifies an HMAC-SHA256 signature over `timestamp.rawBody`, applies a replay window and uses constant-time signature comparison.
- It validates event identity/type only after signature verification.
- It requires an atomic event-store claim before invoking side effects.
- Completed duplicates are acknowledged without reprocessing; in-progress duplicates receive a retryable response.
- Transient processing failure releases the claim and returns 500 so the provider can retry.
- Responses use generic error messages; payloads, secrets and signatures are not logged.

## Signature format

The example expects `X-Example-Signature: t=<unix-seconds>,v1=<hex-hmac-sha256>`. Adapt the header name, canonical signing string, timestamp rules and algorithm to the provider's official specification. Do not assume this format matches Stripe, Paymob or another provider without verifying that provider's documentation.

## Run tests

```bash
node --test tests/*.test.mjs
```

## Production adapter requirements

The handler intentionally accepts an `eventStore` adapter. Its `claim`, `complete` and `release` operations must be transactional and durable across application instances. Use a unique event-ID constraint or equivalent atomic claim, a lease/state model for in-progress events, and recovery for abandoned claims. The in-memory stores in tests are not production implementations.

The downstream `processEvent` must also be idempotent: a crash after a business side effect but before `complete` can cause a provider retry. For expensive work, persist/enqueue the event atomically and return only after durable acceptance; process it through a worker with its own idempotency contract.

Before release, add provider-specific signature fixtures, test-mode callback integration, rate limiting at the edge, observability, secret rotation and a deployed-origin replay test. Never use live payment callbacks as CI fixtures.
