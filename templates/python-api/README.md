# Python API Template

## Suitable for

Python APIs, internal services, scheduled jobs and workers.

## Baseline

- Use a supported Python version and lock dependencies.
- Validate request bodies with explicit schemas.
- Enforce server-side authentication and authorization.
- Configure timeouts for databases and external HTTP requests.
- Keep secrets outside the repository.
- Use structured, redacted logs and graceful shutdown.

## Production checks

Add unit/integration tests, formatting/lint/type checks, vulnerability scanning, health checks, migration handling and a documented deployment/rollback procedure. Do not run a development server in production.
