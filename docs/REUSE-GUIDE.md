# Reuse Guide

## Goal

Use this repository as a source of reusable policies and starting-point documentation. It is deliberately not one universal runtime or backend.

## Recommended reuse sequence

1. Create the target repository.
2. Select one main stack guide from `templates/`.
3. Copy the root files that fit: `.gitignore`, `.editorconfig`, `.gitattributes`, `SECURITY.md`, `CONTRIBUTING.md` and the relevant GitHub workflows.
4. Replace generic names, URLs, environment variables and ownership details.
5. Write a project-specific README and architecture description.
6. Add framework-specific dependency manifests, tests, linting, build and deployment configuration.
7. Configure secrets and provider dashboards outside source control.
8. Complete the security and deployment checklists using verifiable evidence.

## Selecting a template

- `static-site`: HTML/CSS/JavaScript or a generated static site.
- `react-vite`: client-side React application built with Vite.
- `nextjs`: Next.js application with server and/or client components.
- `node-api`: Node.js HTTP API or worker.
- `python-api`: Python API or worker.
- `supabase`: optional Supabase backend integration.

## Do not copy blindly

Review every file for framework version, hosting assumptions, licenses, paths, environment variable names and security impact. Remove irrelevant files. Never copy secrets, test data containing personal information, or production database dumps.

## Production definition

A project is ready only after its own build, tests, security controls, deployment, monitoring, backup/restore and rollback have been verified. This starter repository does not provide that verification for downstream projects.
