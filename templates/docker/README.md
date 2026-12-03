# Container Template Guide

This guide describes container hardening; it is not a complete Dockerfile.

- Use a small, maintained base image and pin an explicit version or digest.
- Use multi-stage builds to keep compilers and development tools out of runtime images.
- Run as a non-root user.
- Do not bake secrets into image layers, build arguments or environment defaults.
- Add a restrictive .dockerignore file.
- Keep the writable filesystem minimal and use read-only mode where feasible.
- Define health checks and graceful shutdown behavior.
- Scan images and dependencies before release.
- Set CPU, memory and process limits in the runtime platform.
- Generate an SBOM where required.

Document image provenance, patch cadence, registry permissions and rollback tags.
