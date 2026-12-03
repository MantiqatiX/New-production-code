# Authentication and Authorization Template

Use this provider-neutral checklist when adding user accounts.

## Authentication

- Choose a maintained identity provider or a well-reviewed framework.
- Prefer secure, short-lived sessions and safe refresh/rotation behavior.
- Configure MFA for privileged accounts where supported.
- Make account recovery resistant to account takeover.
- Restrict redirect URLs and allowed origins.
- Rate-limit login, recovery and verification endpoints.

## Authorization

- Define roles and permissions from actual business requirements.
- Enforce authorization on the server for every protected resource and action.
- Check ownership and tenant boundaries at the data-access layer.
- Deny by default and avoid trusting role claims supplied by the browser.
- Test both permitted and denied cases.

## Operations

Document account deletion, session revocation, audit events, support procedures and provider outage behavior. Never log passwords, reset tokens, session cookies or access tokens.
