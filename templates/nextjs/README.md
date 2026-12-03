# Next.js Template

## Suitable for

Server-rendered sites, full-stack web applications, dashboards and APIs.

## Baseline

- Use a supported Node.js LTS and lock dependency versions.
- Separate server-only modules from client components.
- Keep secrets in server-side environment variables.
- Variables prefixed with `NEXT_PUBLIC_` are exposed to the browser.
- Protect server actions, route handlers and data access with server-side authorization.
- Configure image domains, caching, headers and runtime per deployment platform.

## Production checks

Run lint, type checking, tests and a production build. Verify authentication callbacks, middleware behavior, server/client boundaries, error handling and cache invalidation.
