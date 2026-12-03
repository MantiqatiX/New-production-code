# Contributing

## Before changing code

1. Read the project README and architecture notes.
2. Check existing issues and pull requests to avoid duplicate work.
3. Confirm the change belongs in the shared baseline rather than a project-specific template.

## Change process

- Keep changes focused and small.
- Explain the problem and intended behavior.
- Add or update documentation when behavior, setup or operations change.
- Never commit secrets, generated credentials, customer data or local environment files.
- Prefer explicit configuration over hidden defaults.
- Include tests appropriate to the affected stack. Do not claim a test passed unless it was run.

## Pull requests

A pull request should state:
- what changed and why;
- how it was tested;
- any migration, security or deployment implications;
- rollback considerations for operational changes.

Maintainers may request changes that improve security, clarity, compatibility or maintainability.
