# React + Vite Template

## Included runnable starter

This folder contains a minimal React application with:
- Vite development server and production build;
- accessible page structure and keyboard-visible focus;
- responsive styling and a browser-safe example UI;
- a public environment-variable example.

## Run locally

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Environment and security

See [the example file](.env.example). Vite variables prefixed with `VITE_` are embedded in browser assets and are public. Never put private service credentials, signing keys or database passwords in them.

Before production, add linting, component/unit tests, error reporting, route handling, accessibility checks and deployment-specific SPA fallback/cache configuration. Enforce authorization in trusted backend services; client-side route guards are not security controls.
