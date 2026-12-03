# Node.js API Template

## Included runnable starter

This folder contains a minimal HTTP API using Node.js built-in modules and no third-party runtime dependencies.

- `src/server.js`: health/readiness routes, JSON status endpoint, safe default headers, exact-origin CORS allowlist, request timeout settings and graceful shutdown.
- `src/server.test.js`: built-in Node test-runner coverage for health, status, CORS, 404 and method handling.
- `package.json`: start, test and syntax-check scripts.
- `.nvmrc`: Node.js 26 LTS baseline.

## Run locally

```bash
npm test
npm run check
npm start
```

Open `http://127.0.0.1:3000/health/live` to verify the process is responding. Configure `HOST=0.0.0.0` only when required by the deployment platform. Configure `CORS_ALLOWED_ORIGINS` with exact trusted origins separated by commas.

## Before production

This is a deliberately small runtime skeleton, not a complete business API. It does not implement user authentication, authorization, database access, rate limiting, request-body parsing, distributed tracing or dependency health checks.

Before adding protected endpoints:
- add provider-backed authentication and server-side object/tenant authorization;
- validate request schemas and body sizes;
- add rate limiting and abuse protection;
- connect dependencies with bounded timeouts and readiness checks;
- define logs, metrics, alerts, migrations, backups and rollback;
- add integration and end-to-end tests.

Do not expose sensitive data or business actions through unauthenticated routes. Review the architecture and production checklists before deployment.
