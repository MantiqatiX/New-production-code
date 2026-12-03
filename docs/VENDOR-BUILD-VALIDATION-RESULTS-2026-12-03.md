# External Vendor Build Validation — 2026-12-03

**Destination:** `MantiqatiX/New-production-code`  
**Validation run:** [External vendor build validation #47116372885](https://github.com/MantiqatiX/New-production-code/actions/runs/47116372885) — completed with expected validation failures.  
**Method:** each source is copied into a disposable `RUNNER_TEMP` directory; the committed `external-vendor/` snapshots are not edited. All environment values are non-production placeholders.

## Current results

| Source | Install | Static/type check | Production build | Result |
|---|---|---|---|---|
| Mercur | Not repeated here | Not repeated here | Not repeated here | Exact pinned SHA has successful upstream CI evidence; see the source completeness audit |
| Mkdirs | Frozen pnpm install passed | Read-only Biome check failed: 93 errors and 3 warnings; no files were rewritten | JavaScript compilation and static generation reached 31/31 pages; export failed at `/sitemap.xml` because the dummy Sanity token returned HTTP 401 | Not certified |
| Supabase SaaS Auth | pnpm install completed without a lockfile; peer-dependency warnings | TypeScript failed | Next.js compiled JavaScript, then failed during type validation | Not certified |

## Supabase SaaS Auth — confirmed validation failures

The isolated dependency resolution selected React 19.3.1 while `@react-email/components@0.0.22` and its child packages declare React 18 peer requirements. pnpm allowed the install to complete with peer warnings; this does not resolve the compatibility issue.

TypeScript reported:
- Missing module `lib/database.types.ts`, imported by the Supabase client modules.
- Implicit `any` parameters for cookie callbacks in `app/auth/callback/route.ts`, `lib/supabase/server.ts` and `middleware.ts`.

The Next.js build compiled the application bundle, but failed at `app/invite/[token]/page.tsx`: the page's `params` type is a plain object while the resolved Next.js 15.5.29 `PageProps` expects a Promise. The installed Next.js version was resolved from the broad `^15.0.0` range because the upstream source has no committed lockfile.

Next.js also warned that `experimental.serverComponentsExternalPackages` in `next.config.ts` has moved to the top-level `serverExternalPackages` option.

These are source/dependency compatibility findings in the pinned starter, not errors caused by the destination repository. No source snapshot file was changed.

## Mkdirs — confirmed validation findings

The upstream frozen pnpm lockfile installed successfully in the disposable working copy.

The read-only command `pnpm exec biome check .` inspected 346 files and reported 93 errors and 3 warnings, including formatter differences and invalid-use-before-declaration diagnostics in generated Sanity types. It made no changes. The upstream `lint` script is deliberately not invoked because it includes `--write` and would mutate the vendor source.

The Next.js production build compiled the application and generated 31/31 static pages. The static export then failed while building `/sitemap.xml`: the Sanity query used the deliberately dummy CI token and received HTTP 401 (`Session not found`). This does not prove the same query will fail with a valid project/dataset/token, but it means the production build has not been verified. Repeat in a derived copy using a real, least-privilege non-production Sanity project or a controlled fixture/mocked data source. The 93 Biome diagnostics remain unresolved; no source files were rewritten.

## Required remediation — derived copies only

1. Mkdirs: resolve the 93 Biome diagnostics in a derived copy, regenerate or adjust generated Sanity type output where appropriate, then run the production build and tests. Add tests because the pinned source has no test/spec inventory.
2. Supabase SaaS Auth: add the generated database type file, type the Supabase SSR cookie callbacks, update the invite page to the resolved Next.js params contract, correct the deprecated Next.js config option, reconcile React Email peer compatibility, and generate a reviewed lockfile.
3. Supabase SaaS Auth: separately resolve the already documented missing invitation RPC, notification schema/API mismatch, price-ID authorization, webhook persistence handling, API-key update restriction, and SECURITY DEFINER/search-path issues. A successful build alone will not fix these database/security blockers.
4. Keep all fixes outside `external-vendor/`. Apply them only in separately named derived copies, with migration, authorization and regression tests.

## Interpretation

This is an initial install/typecheck/build probe, not a complete security audit or production certification. No live Supabase project, Sanity dataset, Stripe account, Resend account, or production credential was used.
