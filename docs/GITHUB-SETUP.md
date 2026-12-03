# GitHub Repository Setup

Workflows do not replace repository settings. Review these settings when creating a new repository from this baseline.

## Branch protection for main

In Settings → Rules → Rulesets, create a branch ruleset targeting `main` and, where practical, enable:

- Require a pull request before merging.
- Require at least one approval from an appropriate reviewer.
- Dismiss stale approvals when new commits are pushed.
- Require approval of the most recent reviewable push.
- Require status checks before merging; select the `Baseline validation` check after its first successful run.
- Require branches to be up to date before merging.
- Require conversation resolution.
- Block force pushes and branch deletion.
- Apply the rules to administrators unless an explicit break-glass policy is documented.

For a solo-maintained project, document how independent review is handled rather than treating self-approval as meaningful review.

## Security features

In Settings → Advanced Security / Code security and analysis, enable the features available for the repository and its plan:

- Dependabot alerts and security updates.
- Secret scanning and push protection.
- Code scanning / CodeQL results.
- Private vulnerability reporting, if supported.

Some security features depend on repository visibility, organization policy or a GitHub Advanced Security entitlement. Confirm availability before making these controls release requirements.

## Actions permissions

In Settings → Actions → General:

- Prefer read-only default workflow permissions.
- Require approval for workflows from external contributors where appropriate.
- Restrict allowed actions to trusted publishers or a reviewed allowlist if the organization uses that policy.
- Keep production deployment secrets in environment-scoped secrets with approvals, not in repository files.

## Release safety

Protect release tags where practical, require review for changes to workflow files, and document the recovery owner and rollback procedure.
