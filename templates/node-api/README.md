# Node.js API Template

## Suitable for

REST/GraphQL APIs, background workers and webhook consumers.

## Baseline

- Select a supported Node.js LTS release and pin it in project tooling.
- Add schema-based request validation and centralized error handling.
- Apply authentication, object-level authorization and rate limits.
- Set request, database and outbound HTTP timeouts.
- Verify webhook signatures and make handlers idempotent.
- Use structured logs with request IDs; redact credentials and personal data.

## Production checks

Add unit/integration tests, health/readiness endpoints, graceful shutdown, migration strategy and dependency scanning. Document worker retry and dead-letter behavior where applicable.
