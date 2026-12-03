# Source Provenance

Imported on 2026-12-03 from repositories owned by the connected GitHub account. Neither inspected source repository contained a `LICENSE` file at the pinned revisions, so this import is marked internal-use/source-reference and is not advertised as an openly licensed package.

## Pinned source revisions

- `MantiqatiX/mantiqatiX`: `f85b6f3227368534635499283562d4a83f6eea12`
- `MantiqatiX/Manty`: `4e9befeae315d751ea330d0f15a5ae66e9b72441`
- Destination base before import: `c69ed031edc890352ac7e3b6fa82a427f7f085a2`

## Copied source files

| Source repository/path | Source blob SHA | Destination |
|---|---|---|
| mantiqatiX: `src/lib/catalogAdminClient.ts` | `3a4c80b9df384e978686b5c1b3c9744a4dbb88fa` | `src/lib/catalogAdminClient.ts` |
| mantiqatiX: `supabase/functions/catalog-admin/index.ts` | `37fe981bb81a719df3b096167302ef37a06d61ad` | same path |
| mantiqatiX: `supabase/functions/catalog-admin/_shared/catalog-item-details.mjs` | `f78d270b198b9fba274375d96af5e50bbd589d4a` | same path |
| mantiqatiX: `supabase/functions/catalog-admin/_shared/promotional-images.mjs` | `588716b29d1aa5f73225a6c2dd33bf75337a74ca` | same path |
| mantiqatiX: `supabase/functions/public-catalog-directory/index.ts` | `d7374fdd5c1dc73be303253b36d5739866333ab4` | same path |
| mantiqatiX: `supabase/functions/public-catalog-directory/_shared/activity-module-overrides.mjs` | `2ccd9796135478b1eeba1507b9ac5963bbff934b` | same path |
| mantiqatiX: `supabase/functions/public-catalog-directory/_shared/public-contact-visibility.mjs` | `9340de9e5e35f49103a8ee6262b4e12c52c278b7` | same path |
| mantiqatiX: `supabase/functions/public-catalog-directory/_shared/public-price-visibility.mjs` | `4fed450c73aeb9d799c613442f139e004d29a9d6` | same path |
| mantiqatiX: `supabase/functions/public-catalog-directory/_shared/promotional-images.mjs` | `588716b29d1aa5f73225a6c2dd33bf75337a74ca` | same path |
| mantiqatiX: `supabase/functions/public-catalog-directory/_shared/public-text-visibility.mjs` | `7b911341e52519172d6ecbd24da4d6d420713f45` | same path |
| mantiqatiX: `supabase/migrations/20261202232634_catalog_price_scope_version_lock.sql` | `572702a93db5ef1a35185edce10c8ffbca2705ac` | `reference-only/migrations/...` |

## Adapted/new files

- `src/lib/supabaseClient.ts`: adapted from the source Supabase client pattern; the Production URL, project reference and publishable key were deliberately removed. Runtime configuration is environment-only.
- `src/lib/googleOAuth.ts`: isolated Google OAuth/session-validation adapter based on Manty's working OAuth flow and the owner-portal session checks.
- README, package metadata, tests and integration notes are new destination files.

The primary source's disabled LoginModal was not copied as a functional login UI. This import does not claim the complete frontend, full backend, database, or all source repository files have been copied.

## Additional copied UI references

| Source repository/path | Source blob SHA | Destination |
|---|---|---|
| Manty: `apps/catalog-frontend/src/context/AppContext.tsx` | `15f5dc525d6745683fca8a40e3184270a247851a` | `reference-only/Manty/apps/catalog-frontend/src/context/AppContext.tsx` |
| Manty: `apps/catalog-frontend/src/components/auth/LoginModal.tsx` | `f3daa9360c87b082994bc4780d553b36be50268a` | `reference-only/Manty/apps/catalog-frontend/src/components/auth/LoginModal.tsx` |
| mantiqatiX: `src/components/admin/AdminDashboard.tsx` | `a284ce138385476a7f6648aec1cac794f7302b0e` | `reference-only/mantiqatiX/src/components/admin/AdminDashboard.tsx` |
| mantiqatiX: `src/components/admin/UnifiedEnterpriseDashboard.tsx` | `256bbfc7fdcf9f616cbc56dcc770dfe7bb1196ca` | `reference-only/mantiqatiX/src/components/admin/UnifiedEnterpriseDashboard.tsx` |
| mantiqatiX: `src/components/merchant/MerchantDashboard.tsx` | `275eb99bfc66fe8dda4029aed2c8c4db201308ea` | `reference-only/mantiqatiX/src/components/merchant/MerchantDashboard.tsx` |

The UI files are reference-only and are not a complete dependency closure. The currently disabled primary-repository login modal was intentionally excluded.
