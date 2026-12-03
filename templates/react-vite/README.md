# React + Vite Template

## Suitable for

Client-side React applications and single-page applications.

## Baseline

- Use a supported Node.js LTS version and commit the package lockfile.
- Add lint, type-check, unit test and production build scripts.
- Keep private service credentials on a server, never in Vite variables.
- Treat all browser state as untrusted; enforce permissions in APIs.
- Configure SPA fallback and cache behavior at the hosting provider.

## Environment

See [the example file](.env.example) for safe placeholder conventions. Vite variables prefixed with `VITE_` are exposed to the browser and must not contain secrets.
