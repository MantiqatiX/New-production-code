# Architecture Guide

Use this document to describe the architecture of each project created from this baseline.

## Required project decisions

Record the following before production implementation:

| Area | Decision to document |
|---|---|
| Application shape | Static site, SPA, server-rendered app, API, worker or monolith |
| Runtime | Language, framework, supported versions and hosting runtime |
| Data | Database, storage, data ownership and retention |
| Identity | Authentication provider, session model, MFA and account recovery |
| Authorization | Roles, permissions, tenant boundaries and server-side enforcement |
| Integrations | External APIs, webhooks, retries, timeouts and failure handling |
| Operations | Logs, metrics, traces, alerts and incident owner |
| Delivery | CI checks, deployment strategy, migrations and rollback |

## Recommended boundaries

- Keep UI, domain/business rules and infrastructure concerns separated.
- Validate input at trust boundaries.
- Enforce authorization on the server for every protected operation.
- Treat browser input, uploaded files, webhooks and third-party responses as untrusted.
- Keep secrets in a managed secret store.
- Make side-effecting operations idempotent where retries are possible.
- Define timeouts, retry limits and dead-letter handling for asynchronous work.

## Data and tenancy

Document data classification, ownership, retention, deletion, backup and restore requirements. For multi-tenant systems, define tenant isolation explicitly and test attempts to cross tenant boundaries.

## Architecture decisions

For significant trade-offs, create an Architecture Decision Record (ADR) containing context, options, decision, consequences, owner and date. Do not leave important security or data decisions implicit.
