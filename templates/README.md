# Templates

Choose one application stack and add only the capability templates the project needs. The application starters below contain runnable code; capability folders provide focused implementation guidance or optional SQL examples.

## Runnable application starters

| Template | Included | Local verification |
|---|---|---|
| [Static site](static-site/README.md) | HTML, CSS and JavaScript page | Serve `site/` with a static server |
| [React + Vite](react-vite/README.md) | React entry point, responsive UI and Vite build | `npm install && npm run build` |
| [Next.js](nextjs/README.md) | App Router page, root layout and production config | `npm install && npm run build` |
| [Node.js API](node-api/README.md) | HTTP server, health endpoints and Node tests | `npm run check && npm test` |
| [Python API](python-api/README.md) | FastAPI app and liveness test | `pip install -r requirements.txt && python -m unittest discover -s tests -v` |

## Optional backend integration

- [Supabase](supabase/README.md) — project setup guidance and an example RLS-protected profiles migration. Review SQL before applying it.
- [Authentication and authorization](auth/README.md) — provider-neutral identity and access-control guidance.
- [Webhook consumer](webhook/README.md) — signature verification, replay protection and idempotency guidance.
- [Background worker](background-worker/README.md) — retries, idempotency and operational guidance.
- [Container hardening](docker/README.md) — image and runtime security guidance; the Node API also includes a sample Dockerfile.

## Project-specific reference — excluded from generic starters

`mantiqatix-core/` is a retained, project-specific MantiqatiX reference import. It contains code and contracts tied to MantiqatiX membership, platform-admin authorization and Supabase Edge Functions. It is **not** a stack-neutral starter, is not part of the three `external-vendor/` snapshots, and must not be selected, merged into a generic template or connected to a live MantiqatiX environment unless explicitly requested. Keep it isolated and unchanged while building the independent reusable library.

## Important

A runnable starter is not a complete production application. Add project-specific authorization, data access, observability, deployment, backups, restore tests and security verification before launch. Pin dependencies with lockfiles in each generated project.
