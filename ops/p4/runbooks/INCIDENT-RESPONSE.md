# Runbook — Incident Response

## Preparation

Before production use, identify the incident commander/owner, technical responders, communications owner and escalation route. Adapt the severity model to customer impact, data exposure, service availability, safety and legal obligations.

## Response sequence

1. **Detect and record:** assign an incident ID; record first-seen time in UTC, symptoms, affected service and initial evidence.
2. **Triage:** determine severity, scope, affected data classes and customer impact. Preserve evidence before destructive remediation.
3. **Contain:** disable unsafe functionality, isolate affected workloads or revoke exposed credentials using approved operator access.
4. **Preserve:** retain relevant redacted logs, audit events, provider request IDs and decision timestamps in access-controlled storage.
5. **Recover:** use the relevant backup/restore or rollback runbook. Verify integrity and critical workflows before declaring service restored.
6. **Communicate:** notify internal owners and affected parties according to project policy and applicable obligations.
7. **Close and learn:** document root cause, impact, response gaps and owners/due dates for corrective actions.

## Tabletop drill

Run a scenario in a non-production setting. Example scenarios include a credential exposure, a failed deploy, a database restore need or an alert storm. The exercise should test detection, escalation, owner acknowledgement, containment decision, evidence handling, recovery decision and communications. Do not expose real credentials or production personal data.

Record the scenario, participants, timestamps, decisions, gaps and tracked actions using the incident tabletop evidence template. A tabletop exercise tests the response process; it does not replace a technical restore or rollback drill.
