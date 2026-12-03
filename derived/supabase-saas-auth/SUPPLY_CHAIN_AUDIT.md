# Supply-chain and framework security audit

Audit date: 2026-12-04
Scope: `derived/supabase-saas-auth/` and its GitHub Actions workflows.

## Validation evidence for this revision

Reviewed commit: `cc97a6d1af4d681b4a7e81dec8e6a1e5450b8bc3`.

The completed GitHub Actions run for this exact commit reports success for:
- Supabase configuration validation.
- Starting the disposable local Supabase stack.
- Replaying the complete timestamped migration chain.
- SQL privilege regression checks.
- pgTAP database integration tests.
- Lint, TypeScript type checking and production build.
- Package-level `npm audit --audit-level=high`.
- Repository baseline validation and CodeQL.

The successful run is evidence for this reviewed commit only. It does not prove the two-session owner-removal concurrency cases, hosted-project configuration, secret provisioning, or downstream production readiness.

## 1. Framework version

The previous CI run installed Next.js 15.1.2 from the broad `^15.0.0` range. That version was below published App Router security fixes.

The package now pins:
- `next: 15.5.29`
- `eslint-config-next: 15.5.29`

The selected framework version was included in the successful lint, typecheck and production-build workflow for the reviewed commit. Recheck the framework support policy before selecting a line for a new downstream application.

References:
- https://github.com/vercel/next.js/releases/tag/v15.5.29
- https://github.com/vercel/next.js/security/advisories/GHSA-pc58-hwjq-p385
- https://nextjs.org/support-policy

## 2. React Email dependency-tree remediation

The previous `react-email@3.0.0` dependency introduced an old nested Next.js version and vulnerable transitive packages into the install tree. It also used deprecated component packages.

The package has migrated to:
- `react-email: 6.11.18`
- Email-template imports from `react-email`.
- Removal of the old `@react-email/components` dependency.

The migration follows React Email's v6 export model.

References:
- https://www.npmjs.com/package/react-email
- https://github.com/resend/react-email/blob/canary/packages/react-email/CHANGELOG.md

## 3. Other dependency security updates

- `@supabase/ssr: 0.12.7` and `@supabase/supabase-js: 2.120.0` — aligned the SSR helper with the JS SDK after TypeScript exposed `never` table inference with the old 0.5.x SSR package.
- `zod: 4.6.7` — upgraded from Zod 3 because the relevant high-severity collection-validation advisory has no patched 3.x release; the Auth webhook metadata schema was updated for the Zod 4 `z.record` signature.
- `supabase: 3.5.0` — upgraded to CLI v3. The local database config uses PostgreSQL 17.
- PostCSS pinned to `8.5.34`, with a matching nested Next.js override.
- `sharp: 0.35.6` and `tar: 8.0.2` overrides.

The exact reviewed dependency tree passed the package-level high-severity npm audit in the completed workflow. Re-run the audit after every dependency or lockfile change.

References:
- https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
- https://supabase.com/docs/guides/local-development/cli/migrating-to-v3
- https://github.com/advisories/GHSA-7c32-79xj-j3jp
- https://www.npmjs.com/package/postcss
- https://www.npmjs.com/package/sharp

## 4. Lint, database and repository quality

The previous workflow exposed JSX apostrophe errors in application pages and email templates, plus unused imports. Those findings were corrected. The lint script explicitly includes JS, JSX, TypeScript and TSX files.

On reviewed commit `cc97a6d1af4d681b4a7e81dec8e6a1e5450b8bc3`, the latest completed workflow passed:
- `npx supabase config validate`
- Disposable local Supabase startup.
- Full local migration replay.
- `supabase/checks/security_privilege_checks.sql`.
- `supabase test db` through `npm run db:test`.
- ESLint, TypeScript and production build.
- Repository baseline checks and CodeQL.

These checks do not substitute for the separately documented two-session owner-removal tests under READ COMMITTED and REPEATABLE READ.

## 5. Dependency Review availability

The API-backed Dependency Review action previously returned `Forbidden`. The workflow now keeps that result visible but non-blocking and always runs a package-local `npm audit --audit-level=high` fallback.

The completed workflow and package-level npm audit passed on the reviewed commit. Because the Dependency Review step is configured with `continue-on-error`, the overall job result alone does not prove that GitHub's Dependency Graph was available. Verify that setting directly in repository security settings before relying on repository-wide dependency review for future releases.

## 6. Reproducibility gap — still open

There is no committed `package-lock.json` or `npm-shrinkwrap.json` inside the standalone package. CI currently resolves the dependency tree with `npm install`.

Before production certification:
- Generate and commit a reviewed `package-lock.json`.
- Replace `npm install` with `npm ci` in CI and deployment builds.
- Run `npm audit --audit-level=high` against the committed lockfile.
- Keep dependency updates on isolated branches.

A lockfile has not been generated in this revision; reproducibility must not be represented as complete.

## 7. Current release state

| Control | State |
|---|---|
| Next.js 15.5.29 and matching ESLint config | Implemented; lint, typecheck and production build passed on reviewed commit |
| React Email v6 migration | Implemented; included in successful production build |
| Supabase SSR/JS SDK alignment | Implemented; TypeScript check passed |
| Zod 4.6.7 | Implemented; TypeScript check passed |
| Supabase CLI v3.5.0 and PostgreSQL 17 local config | Implemented; config validation and local migration replay passed |
| PostCSS, sharp and tar overrides | Implemented; package-level high-severity npm audit passed |
| Email-template lint and whitespace fixes | Implemented; lint and baseline checks passed |
| Local SQL privilege and pgTAP checks | Passed on reviewed commit |
| Two-session owner-removal concurrency tests | Not run; manual isolated test remains required |
| GitHub Dependency Graph availability | Not confirmed by the overall workflow result |
| Committed package lockfile | Missing |
| Production security certification | Not granted |
