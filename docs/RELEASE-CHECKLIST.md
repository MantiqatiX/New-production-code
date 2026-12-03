# Release Checklist

## Before release
- [ ] Release scope and approver are documented.
- [ ] Changes have been reviewed.
- [ ] Required automated checks pass on the exact release commit.
- [ ] Database migrations are reviewed and backward-compatibility assessed.
- [ ] Secrets and environment configuration are verified.
- [ ] Security and dependency findings are triaged.
- [ ] Staging smoke tests pass.
- [ ] Backup/restore and rollback requirements are understood.
- [ ] Support and incident owners are available.

## During release
- [ ] Deploy the approved artifact.
- [ ] Apply migrations using the documented process.
- [ ] Verify health checks and critical workflows.
- [ ] Monitor errors, latency, resource use and relevant business metrics.

## After release
- [ ] Record deployed commit, artifact and timestamp.
- [ ] Confirm monitoring and alerts are working.
- [ ] Communicate completion to stakeholders.
- [ ] Track remaining issues with owners and due dates.
