# Background Worker Template

- Make jobs idempotent so retries do not duplicate side effects.
- Define bounded retry policies and a dead-letter strategy.
- Set execution timeouts and concurrency limits.
- Use leases or atomic claims when multiple workers share a queue.
- Handle graceful shutdown and in-flight work.
- Record job ID, attempt, duration and outcome without logging sensitive payloads.
- Monitor queue depth, age of oldest job, failure rate and processing latency.
- Document replay, cancellation and manual recovery procedures.

For financial or inventory operations, use database constraints and transactional patterns in addition to application-level checks.
