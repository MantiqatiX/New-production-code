# Incident Response

Adapt this guide to the project's risk profile and name real responders before production.

## Severity

Define severity levels using customer impact, data exposure, service availability, safety and regulatory obligations. Document the escalation path and who may declare an incident.

## Response sequence

1. **Detect and record:** capture time, affected systems, symptoms and initial evidence.
2. **Triage:** estimate scope and severity without destroying evidence.
3. **Contain:** revoke exposed credentials, isolate affected services or disable unsafe functionality.
4. **Preserve evidence:** retain relevant logs and audit trails with restricted access.
5. **Recover:** restore trusted services, rotate credentials and verify integrity.
6. **Communicate:** notify stakeholders and affected users as required by applicable law and policy.
7. **Review:** document root causes, contributing factors, impact, response gaps and corrective actions.

## Incident record

Record incident ID, timeline (UTC), severity, systems, data categories, impact, containment, decisions, communications, evidence location, recovery status and action owners.

Do not put passwords, access tokens, raw personal data or exploitable details in public issues or public chat.

## After-action review

Schedule a blameless review. Track corrective actions to completion and test the revised detection and recovery procedures.
