# Runbook — Secret Rotation

## Routine rotation

1. Identify the secret, owning service, environment scope and dependent consumers.
2. Create a replacement in the approved secret manager without exposing it in tickets or source control.
3. Update the target environment through the platform's protected configuration channel.
4. Restart/redeploy only the required service using the documented procedure.
5. Verify the integration and audit access without printing the secret.
6. Revoke the old value after successful verification.
7. Record secret identifier/version, operator, UTC timestamps and evidence reference; do not record the secret value.

## Suspected exposure

1. Treat the secret as compromised and revoke/rotate it promptly.
2. Check provider audit logs for unexpected use.
3. Identify dependent services and rotate related credentials if trust boundaries may overlap.
4. Preserve redacted evidence and follow the incident-response procedure.
5. Remove the source of exposure and scan repository history/artifacts where relevant. Deleting the current file alone is not sufficient.
