# Next.js Template

## Included runnable starter

This folder contains a minimal App Router application with:
- root layout and metadata;
- responsive landing page;
- strict server/client boundary guidance;
- production build configuration and environment placeholders.

## Run locally

```bash
npm install
npm run dev
npm run build
npm start
```

## Environment and security

See [.env.example](.env.example). Variables prefixed with `NEXT_PUBLIC_` are exposed to the browser. Keep secrets in server-only environment variables and never import secret-bearing modules into client components.

Before production, add authentication and server-side authorization, database migrations, form validation, rate limiting, automated tests, error reporting and deployment-specific cache/security-header configuration. Protect server actions and route handlers exactly like public API endpoints.
