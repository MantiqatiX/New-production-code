# Deployment Guide

This guide is a checklist, not an automated deployment configuration. Adapt it to the chosen host and framework.

## Environments

Maintain separate development, staging and production environments. Use separate credentials and data stores. Production data should not be copied into development unless it has been appropriately anonymized and approved.

## Before first production deployment

- [ ] Confirm supported runtime and framework versions.
- [ ] Configure environment variables in the hosting platform or secret manager.
- [ ] Set production domain, HTTPS and redirect URLs.
- [ ] Configure database access, migrations and least-privilege credentials.
- [ ] Configure storage access and upload limits, if used.
- [ ] Configure authentication callback URLs and allowed origins, if used.
- [ ] Configure CORS and security headers for the actual application.
- [ ] Verify health checks and useful operational logs.
- [ ] Configure monitoring and alert ownership.
- [ ] Verify backup schedule and perform a restore test.
- [ ] Document rollback steps and database migration compatibility.
- [ ] Test the deployed application using production-like scenarios.

## Release process

1. Review the exact commit and changes.
2. Run automated checks and relevant tests.
3. Deploy to staging.
4. Verify migrations, integrations and critical user journeys.
5. Approve and deploy the same immutable artifact to production where possible.
6. Run smoke tests and inspect logs/metrics.
7. Roll back promptly if critical behavior is broken.

## Rollback

Document how to restore the previous application version and how to handle database changes that are not backward-compatible. A code rollback alone may not reverse a destructive migration.
