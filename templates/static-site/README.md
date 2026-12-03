# Static Site Template

## Included starter

A minimal responsive page is available in `site/`:
- semantic HTML with skip navigation and labeled sections;
- a small stylesheet with responsive layout and visible keyboard focus;
- a tiny JavaScript file that updates the footer year without injecting HTML.

Serve the `site/` directory with a local static server during development.

## Smoke tests

Run `node --test tests/*.test.mjs` from this directory. The checks cover document metadata, semantic landmarks, the skip link, local stylesheet/script references, visible keyboard focus and safe footer-year text updates. These are static smoke tests, not a substitute for real browser and assistive-technology testing.

## Production guidance

- Keep source files separate from generated output.
- Avoid embedding private API keys in browser JavaScript.
- Use HTTPS and restrictive hosting permissions.
- Configure security headers at the host/CDN.
- Validate and sanitize any content rendered from external sources.
- Add accessibility, responsive layout and browser tests appropriate to the site.

Verify canonical URLs, redirects, metadata, sitemap/robots rules, analytics consent where required, asset caching and a rollback path. A static site must not contain server credentials.
