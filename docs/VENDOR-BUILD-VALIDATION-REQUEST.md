# External vendor build validation request

This file intentionally triggers the isolated build-validation workflow once on the destination repository's main branch.

The workflow copies only these pinned snapshots into disposable runner-temporary directories and runs checks there:
- Mkdirs: frozen pnpm install, read-only Biome check, and Next.js production build.
- Supabase SaaS Auth: npm dependency installation without creating a lockfile, TypeScript typecheck, and Next.js production build.

The external-vendor source snapshots are never modified by these commands. Dummy CI environment values are used; no production credentials, Supabase project, Sanity dataset, Stripe account, or Resend account is connected.

Mercur is not rebuilt here because the exact pinned commit already has a successful upstream CI run covering its build/typecheck, lint, HTTP integration test shards, and release job. Its snapshot integrity is independently checked by vendor-external-sources.yml.

This run is an initial compatibility/build probe, not production certification. Any failures must be investigated in a separate derived copy. Do not fix the pinned upstream folders in place.
