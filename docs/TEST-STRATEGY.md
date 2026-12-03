# Test Strategy

Define the test strategy per application and risk level.

## Test layers

- **Unit:** deterministic business rules and edge cases.
- **Integration:** database queries, service boundaries and third-party adapters.
- **Contract:** API schemas, webhook payloads and compatibility.
- **End-to-end:** critical user journeys in a production-like environment.
- **Security:** authorization boundaries, input handling, abuse controls and dependency vulnerabilities.
- **Operational:** health checks, graceful shutdown, migrations, backup restore and rollback.

## Required practices

- Test denied access as deliberately as successful access.
- Include empty, malformed, oversized and unexpected input.
- Test concurrency and retries for money, orders, inventory and other side effects.
- Use synthetic data and isolated test credentials.
- Avoid brittle tests that depend on uncontrolled external services.
- Record exact commands and results in the pull request.

## Release rule

A passing test suite reduces risk; it does not prove the absence of defects. Critical flows must also be manually verified in staging.
