# Supply-chain and framework security audit

Audit date: 2026-12-03
Scope: `derived/supabase-saas-auth/` and its GitHub Actions workflows.

## 1. Framework version

The previous CI run installed Next.js 15.1.2 from the broad `^15.0.0` range. That version was below several published App Router security fixes.

The package now pins:
- `next: 15.5.29`
- `eslint-config-next: 15.5.29`

The Next.js 15.5.29 release is the patched version for the November 2026 Next.js security fixes; the 15.5 line is in Maintenance LTS through January 31, 2027. Recheck the support policy before choosing a framework line for a new project.

References:
- https://github.com/vercel/next.js/releases/tag/v15.5.29
- https://github.com/vercel/next.js/security/advisories/GHSA-pc58-hwjq-p385
- https://nextjs.org/support-policy

## 2. React Email dependency-tree remediation

The previous `react-email@3.0.0` dependency introduced an old nested Next.js version and vulnerable transitive packages into the install tree. It was also using deprecated component packages.

The package has now migrated to:
- `react-email: 6.11.18`
- Imports in the email templates now come from `react-email`.
- The old `@react-email/components` dependency has been removed.

This follows React Email's v6 migration instructions, which consolidate components and rendering utilities into `react-email`. The CLI package's development-only dependencies are not part of its published dependency tree.

References:
- https://www.npmjs.com/package/react-email
- https://github.com/resend/react-email/blob/canary/packages/react-email/CHANGELOG.md

## 3. Other dependency security updates

- `@supabase/ssr: 0.12.7` and `@supabase/supabase-js: 2.120.0` — aligned the SSR helper with the current JS SDK after TypeScript exposed `never` table inference with the old 0.5.x SSR package.
- `react-email: 6.11.18` — moved templates to the consolidated React Email v6 exports and removed the deprecated `@react-email/components` package.
- `zod: 4.6.7` — upgraded from Zod 3 because the high-severity collection-validation advisory has no patched 3.x release; the fix starts at 4.6.6. The Auth webhook metadata schema was updated for the Zod 4 two-argument `z.record` signature.
- `supabase: 3.5.0` — upgraded from the 1.x CLI to the current v3 line. The local database config uses PostgreSQL 17 because CLI v3 removed PostgreSQL 14 support.
- Pinned PostCSS directly to `8.5.34` and scoped a matching override to the nested Next.js dependency to prevent the framework tree from resolving a vulnerable copy.
- Overrides:
  - `sharp: 0.35.6` (above the 0.35.5 fixes in the audit report).
  - `tar: 8.0.2` (above the 8.0.1 affected range).

References:
- https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
- https://supabase.com/docs/guides/local-development/cli/migrating-to-v3
- https://github.com/advisories/GHSA-7c32-79xj-j3jp
- https://www.npmjs.com/package/postcss
- https://www.npmjs.com/package/sharp

## 4. Lint and repository quality

The previous workflow exposed JSX apostrophe errors in application pages and all three email templates, plus unused imports. Those source findings have been corrected. The lint script now explicitly includes JS, JSX, TypeScript, and TSX files.

The repository whitespace-check failure caused by trailing whitespace in this document was also corrected.

The latest CI rerun is still required to confirm those corrections; source edits are not represented as passing until the new run completes.

## 5. Dependency Review availability

The repository Dependency Review action previously returned `Forbidden` when requesting dependency metadata. GitHub documents Dependency Graph as a prerequisite for this action.

The workflow now keeps the API-backed Dependency Review result visible but non-blocking when the endpoint is unavailable, then performs a package-local `npm audit --audit-level=high`. This is a fallback, not a replacement for repository-wide Dependency Review. Enable Dependency Graph in repository security settings to restore the full action.

Reference:
- https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/configure-dependency-review-action

## 6. Reproducibility gap

There is still no committed `package-lock.json` or `npm-shrinkwrap.json` inside the standalone package. CI currently resolves the dependency tree with `npm install`.

Before production certification:
- Generate and commit a reviewed `package-lock.json`.
- Replace `npm install` with `npm ci` in CI and deployment builds.
- Run `npm audit --audit-level=high` against the committed lockfile.
- Keep dependency updates on isolated branches.

## 7. Current release state

| Control | State |
|---|---|
| Next.js 15.5.29 selected | Implemented; CI rerun pending |
| React Email v6 migration | Implemented; CI rerun pending |
| Supabase SSR/JS SDK alignment | Implemented; TypeScript verification pending |
| Zod v4 webhook schema | Implemented; TypeScript verification pending |
| Next.js nested PostCSS override | Implemented; npm audit rerun pending |
| Zod 4.6.7 | Implemented; typecheck pending |
| Supabase CLI v3.5.0 and PostgreSQL 17 local config | Implemented; local CLI validation pending |
| PostCSS, sharp, and tar overrides | Implemented; audit rerun pending |
| Email-template lint and whitespace fixes | Implemented; CI rerun pending |
| GitHub Dependency Graph | Blocked by repository security setting |
| Committed lockfile | Missing |
| Production security certification | Not granted |
