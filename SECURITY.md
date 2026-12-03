# Security Policy

## Supported versions

Security fixes are provided for the current maintained default branch. Projects copied from this baseline must define their own supported-version policy.

## Reporting a vulnerability

Do not publish exploitable vulnerability details in a public issue.

Use GitHub's **Private vulnerability reporting** feature when it is enabled for this repository. Otherwise, contact the repository owner through a private channel listed on the GitHub profile. Include:
- affected component and version or commit;
- impact and realistic attack scenario;
- reproduction steps or a minimal proof of concept;
- any suggested mitigation.

Do not include live credentials, personal data, or production customer data in a report.

## Response expectations

The maintainer should acknowledge a report, assess severity and scope, coordinate a fix, and publish an advisory when appropriate. Timelines depend on severity and the ability to reproduce the issue.

## Baseline security rules

- Never commit secrets, private keys, tokens, or production data.
- Use least-privilege permissions for users, tokens, workflows and services.
- Validate and authorize on the server; client-side checks are not access control.
- Keep dependencies and runtimes supported and patched.
- Enable branch protection and require review/checks where practical.
