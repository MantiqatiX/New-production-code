# Webhook Consumer Template

## Inbound endpoint

- Verify the provider's signature using the raw request bytes and the official algorithm.
- Compare signatures in constant time when applicable.
- Enforce timestamp/replay windows if the provider supports them.
- Reject malformed, oversized and unexpected payloads.
- Authenticate before processing business effects.

## Processing

- Persist event identifiers and enforce idempotency.
- Acknowledge quickly after durable acceptance when asynchronous processing is used.
- Retry transient failures with bounded backoff.
- Send permanently failing events to a monitored dead-letter queue.
- Handle duplicate, delayed and out-of-order delivery explicitly.

## Testing

Test valid, invalid, missing and expired signatures, duplicate event IDs, replay attempts, provider retries, timeouts and partial downstream failures.
