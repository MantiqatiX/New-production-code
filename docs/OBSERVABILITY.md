# Observability Guide

## Logs

Use structured logs with timestamps, severity, service name, environment, request/correlation ID and useful error context. Redact credentials, session tokens, payment data and unnecessary personal data.

## Metrics

Track service health and user-impacting outcomes, including request rate, error rate, latency, saturation, queue depth and business-specific failures. Define meaningful thresholds rather than alerting on every transient event.

## Traces

Propagate trace/correlation IDs across service boundaries. Avoid placing secrets or sensitive payloads in span attributes.

## Alerts

Every production alert should identify:
- the user or business impact;
- severity and escalation route;
- initial diagnostic steps;
- the responsible team or operator;
- a runbook or recovery procedure.

Review alert usefulness and noise after incidents. Monitoring configuration must be tested; merely installing an SDK is not sufficient.
