# Runbook — Observability and Alert Validation

## Required signals

Track availability, request/error rate, latency, saturation and dependency health. Add queue depth, background-job age, database health, storage failures and business-specific outcomes where relevant.

## Logging requirements

- Use structured events with UTC timestamps, service, environment, severity and request/correlation IDs.
- Redact passwords, access/refresh tokens, API keys, authorization headers, payment data and unnecessary personal data before export.
- Keep production logs access-controlled and retention-limited.
- Make log access auditable.

## Alert setup

Every alert must identify its severity, user impact, owner, escalation route and runbook. Thresholds are project-specific and must be tied to SLOs or operational risk, not copied blindly from this template.

## Validation drill

1. Use a non-production environment.
2. Trigger a safe, controlled condition (for example a synthetic health-check failure).
3. Confirm the alert fires once within the documented detection window.
4. Confirm the correct owner receives the notification and can open the runbook.
5. Resolve the condition and confirm recovery notification/alert closure.
6. Record timestamps, delivery evidence, false positives and remediation.

Never test alert delivery by intentionally breaking production.
