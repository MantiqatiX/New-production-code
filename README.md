# New-production-code

Reusable production foundation for new software projects.

This repository is a **stack-neutral baseline**, not a preconfigured application. Copy only the files and template guidance that fit the target project. Do not assume that authentication, payments, database hosting, backups, or monitoring exist until a project explicitly configures and tests them.

## Start here

1. Read [the reuse guide](docs/REUSE-GUIDE.md).
2. Choose the closest starting point under [templates/](templates/).
3. Copy the applicable root policies and GitHub workflows.
4. Create a project-specific architecture and deployment plan.
5. Configure secrets in the deployment platform or GitHub Actions secrets. Never commit real credentials.
6. Run the security checklist before exposing a production environment.

## Repository map

- `docs/` — architecture, deployment, reuse and security guidance.
- `templates/` — stack-specific setup notes and environment-variable examples.
- `.github/workflows/` — baseline repository validation and dependency review.
- `.github/ISSUE_TEMPLATE/` — consistent bug and feature reports.

## Principles

- Secure defaults and least privilege.
- No secrets in source control.
- Separate development, staging and production environments.
- Explicit database migrations and tested backup/restore procedures.
- Observable deployments with a rollback path.
- Automated checks before merging.
- Small, reviewable changes and documented ownership.

## Important

This baseline does not make an application production-ready by itself. Production readiness depends on the actual code, infrastructure, data sensitivity, threat model, operational requirements and successful verification in the target environment.

## License

Original materials in this repository are released under the MIT License. See [LICENSE](LICENSE).
