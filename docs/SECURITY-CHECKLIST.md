# Production Security Checklist

Complete and record evidence for every applicable item. Mark non-applicable items with a reason.

## Identity and access
- [ ] Authentication is enforced on protected routes and APIs.
- [ ] Authorization is checked server-side for every sensitive action.
- [ ] Roles and permissions follow least privilege.
- [ ] Account recovery, session expiration and logout are tested.
- [ ] MFA is enabled for privileged operators where supported.

## Secrets and configuration
- [ ] No secrets are committed to Git.
- [ ] Production secrets are stored in a managed secret store.
- [ ] Tokens and database credentials have minimum required scopes.
- [ ] Debug mode and verbose error output are disabled in production.
- [ ] Public frontend configuration contains no secrets.

## Application and data
- [ ] Inputs are validated and outputs safely encoded.
- [ ] Parameterized database operations are used.
- [ ] File uploads have size/type limits and safe storage rules.
- [ ] Rate limits and abuse controls exist for sensitive endpoints.
- [ ] Sensitive data is minimized, protected and retained only as required.
- [ ] Tenant isolation and object-level access are tested where applicable.

## Dependencies and delivery
- [ ] Supported runtimes and dependencies are used.
- [ ] Dependency and secret scanning are enabled where available.
- [ ] CI workflows use minimal permissions.
- [ ] Third-party Actions are pinned or otherwise controlled under project policy.
- [ ] Branch protections and required reviews/checks are configured.

## Operations
- [ ] Logs avoid passwords, tokens and unnecessary personal data.
- [ ] Critical failures generate actionable alerts.
- [ ] Backups are configured and restore-tested.
- [ ] Incident response and contact ownership are documented.
- [ ] Rollback and recovery procedures are tested.

A checked box should be backed by evidence, not an assumption.
