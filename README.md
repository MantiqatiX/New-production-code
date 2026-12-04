# New-production-code

Reusable production foundation for new software projects.

This repository is a **stack-neutral baseline**, not a preconfigured application. Copy only the files and template guidance that fit the target project. Do not assume that authentication, payments, database hosting, backups, or monitoring exist until a project explicitly configures and tests them.

## Start here

1. Read the [reuse decision matrix](docs/REUSE-DECISION-MATRIX.md) and [reuse guide](docs/REUSE-GUIDE.md).
2. Choose the closest starting point under [templates/](templates/).
3. Copy the applicable root policies and GitHub workflows.
4. Read [GitHub repository setup](docs/GITHUB-SETUP.md) and protect the default branch.
5. Create a project-specific architecture and deployment plan.
6. Configure secrets in the deployment platform or GitHub Actions secrets. Never commit real credentials.
7. Complete the [production readiness gate](docs/PRODUCTION-READINESS.md) and security checklist before launch.
8. Adapt the [P4 operations and recovery pack](docs/P4-OPERATIONS-AND-RECOVERY.md) and record project-specific restore, alert, incident and rollback evidence before release.
9. Adapt the [P5 commerce foundation](docs/P5-COMMERCE-FOUNDATION.md) only when the application requires orders, inventory, accounting, wallets or payments.
10. Complete the [P6 release and deployment gate](docs/P6-RELEASE-AND-DEPLOYMENT-GATE.md) against the exact target-project commit and immutable artifact before any controlled release.

## Repository map

- `docs/` — architecture, deployment, data protection, incident response, backup/restore, release and readiness guidance, including the [P4 operations and recovery standard](docs/P4-OPERATIONS-AND-RECOVERY.md), [restore drill evidence record](docs/P4-RESTORE-DRILL-RECORD.md), and [rollback runbook](docs/P4-ROLLBACK-RUNBOOK.md), and the [P3 test and release evidence gate](docs/P3-TEST-AND-RELEASE-GATE.md), the [P5 commerce foundation](docs/P5-COMMERCE-FOUNDATION.md), the [P6 release and deployment gate](docs/P6-RELEASE-AND-DEPLOYMENT-GATE.md), plus the [reuse decision matrix](docs/REUSE-DECISION-MATRIX.md), [template inventory](docs/TEMPLATE-INVENTORY-AND-GAPS.md), [external-source catalog](docs/EXTERNAL-SOURCE-CATALOG.md), [import rules](docs/EXTERNAL-SOURCE-IMPORTS.md), and [2026-12-03 source completeness/reuse audit](docs/SOURCE-COMPLETENESS-AUDIT-2026-12-03.md), and [isolated vendor build results](docs/VENDOR-BUILD-VALIDATION-RESULTS-2026-12-03.md), and [source quality/readiness audit](docs/SOURCE-QUALITY-AUDIT.md).
- `ops/p4/` — reusable operations contract, provider-neutral runbooks and evidence templates for environment separation, secret handling, restore, alert delivery, incident response and rollback. The default contract intentionally remains NOT CONFIGURED / NOT RUN.
- `ops/p5/` — reusable commerce capability contract and sandbox/webhook/settlement evidence templates. Payments and financial capabilities remain disabled or NOT CONFIGURED until downstream evidence exists.
- `ops/p6/` — exact-commit release evidence contract. The default state is NOT CONFIGURED and production deployment is never performed by the validation workflow.
- `templates/commerce/` — provider-neutral payment adapter contract, payment/refund boundary validation and pure order/inventory/ledger/commission/wallet domain helpers; no live provider integration.
- `templates/` — runnable static-site, React/Vite, Next.js, Node.js API and Python API starters; a server-side auth guard; signed webhook and background-worker examples; and a disposable PostgreSQL RLS contract. Provider-specific identity setup, durable event/queue adapters, container scanning and production operations still require project integration. See the [template inventory and verification gaps](docs/TEMPLATE-INVENTORY-AND-GAPS.md) before treating a starter example as a production system.
- `derived/` — independently hardened working copies (currently the Supabase SaaS starter); fixes and validation never alter the preserved upstream snapshots. Each derived copy records its source revision, license and known validation limits.
- `external-vendor/` — complete, independently pinned public-source snapshots for a directory application, a Supabase SaaS starter, and a multi-vendor marketplace. These are committed files, not submodules, and are not integrated into one another or MantiqatiX.
- `.github/workflows/` — baseline CI, P4 operations-contract validation, P5 commerce-contract validation, P6 release-evidence validation, dependency review, CodeQL, OpenSSF Scorecard, source snapshot verification and isolated vendor build probes.
- `.github/ISSUE_TEMPLATE/` — consistent bug and feature reports.

## Principles

- Secure defaults and least privilege.
- No secrets in source control.
- Separate development, preview and production environments.
- Explicit database migrations and tested backup/restore procedures.
- Observable deployments with a rollback path.
- Automated checks before merging.
- Small, reviewable changes and documented ownership.

## Isolation boundary

This repository is an independent reusable library. It does not build, deploy or connect to MantiqatiX or its live Supabase project. The pre-existing `templates/mantiqatix-core/` folder is quarantined as a project-specific reference only; it is not a general-purpose starter and is excluded from the generic template-validation workflow. The three public source snapshots under `external-vendor/` remain independent and unchanged.

## Important

This baseline does not make an application production-ready by itself. Production readiness depends on the actual code, infrastructure, data sensitivity, threat model, operational requirements and successful verification in the target environment. The workflows validate this repository's baseline, build the runnable React/Vite and Next.js starters, test the Node.js and Python API starters, and run selected code/supply-chain checks. They do not test or certify every downstream application.

The P4 checker validates only contract structure and safe defaults. It does not configure cloud providers, inspect live secrets, execute a backup, restore data, deliver alerts or perform rollback.

The P5 checker validates only commerce contract safety defaults; the unit-tested helpers validate local business-rule boundaries only. They do not implement a ledger database, enforce RLS/transactions, integrate a payment provider or reconcile settlements. Live payments remain disabled. See the [P4 operations pack](docs/P4-OPERATIONS-AND-RECOVERY.md).

The P6 checker validates the release evidence contract against the exact CI commit when evidence is configured; an unconfigured contract must remain safely blocked. Passing the checker does not independently prove attached evidence, a real restore drill, or downstream application readiness. Production deployment remains a separate human-approved operation. See the [P6 release and deployment gate](docs/P6-RELEASE-AND-DEPLOYMENT-GATE.md).

The dependency-review and Scorecard workflows have GitHub plan and visibility requirements. Review [GitHub setup](docs/GITHUB-SETUP.md) before switching this repository to private or reusing these workflows elsewhere.

## License

Original materials in this repository are released under the MIT License. See [LICENSE](LICENSE). Third-party snapshots under `external-vendor/` remain governed by their own upstream licenses and notices; the root MIT license does not replace or expand those terms. See [the external-source catalog](docs/EXTERNAL-SOURCE-CATALOG.md) and [import rules](docs/EXTERNAL-SOURCE-IMPORTS.md).
