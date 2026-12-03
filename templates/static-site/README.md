# Static Site Template

## Suitable for

Marketing sites, documentation, landing pages and static catalogs.

## Baseline

- Keep source files separate from generated output.
- Avoid embedding private API keys in browser JavaScript.
- Use HTTPS and restrictive hosting permissions.
- Configure security headers at the host/CDN.
- Validate and sanitize any content rendered from external sources.
- Add accessibility, responsive layout and browser tests appropriate to the site.

## Production checks

Verify canonical URLs, redirects, metadata, sitemap/robots rules, analytics consent where required, asset caching and a rollback path. A static site must not contain server credentials.
