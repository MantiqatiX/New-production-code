# Authentication and Authorization Template

This folder now contains a runnable server-side authorization guard, plus provider integration guidance.

## Included implementation

- `src/guard.mjs` extracts a bounded Bearer credential and delegates session verification to a trusted provider adapter.
- It fails closed when the session provider or permission service is unavailable.
- It checks a resource/action using server-side authorization data before calling the protected route.
- It exposes only the verified user ID to downstream code; client-supplied identity and role headers are ignored.
- It never decodes an unverified JWT or trusts browser-supplied roles.

## Run tests

```bash
node --test tests/*.test.mjs
```

## Required provider adapter

Implement `verifySession(token)` with the maintained SDK from the selected identity provider. It must validate signature, issuer, audience, expiry and revocation/session state. Return `{ userId }` only after successful verification. Do not implement JWT verification with hand-written cryptography.

Implement `authorizeResource({ userId, resourceId, action })` against trusted database rows and tenant/ownership rules. It must not trust role claims supplied by the browser. Use database RLS/constraints as a second authorization boundary.

This is an executable guard skeleton, not a complete identity provider integration: it does not implement signup, password storage, MFA, recovery emails, cookie sessions or provider configuration. Cookie-based sessions also require CSRF protection. Configure rate limits, redirect allowlists, MFA for privileged accounts, session revocation, account deletion and privacy/legal requirements before production.
