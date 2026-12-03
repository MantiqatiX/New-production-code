# Reference-only source snapshot

These files are exact UI/source references copied from the pinned repositories. They are intentionally outside the runnable template source tree and are not imported by the template's tests.

## Manty authentication UI and app context
- `Manty/apps/catalog-frontend/src/components/auth/LoginModal.tsx`
- `Manty/apps/catalog-frontend/src/context/AppContext.tsx`

The Manty modal invokes `loginWithGoogle()`; the app context implements Supabase Google OAuth and session bootstrap. The complete dependency closure for this legacy context (including production data adapters, types, data defaults and utilities) has not been imported here. Use the smaller `src/lib/googleOAuth.ts` adapter as the starting point for the runnable auth integration.

## MantiqatiX dashboards
- `mantiqatiX/src/components/admin/AdminDashboard.tsx`
- `mantiqatiX/src/components/admin/UnifiedEnterpriseDashboard.tsx`
- `mantiqatiX/src/components/merchant/MerchantDashboard.tsx`

These large components depend on the original application's types, contexts, utility modules and runtime data adapters. They are preserved for reference and must not be dropped into another app without importing and reviewing that dependency closure.

## Deliberately not copied as a working login
The current primary-repository `src/components/auth/LoginModal.tsx` explicitly reports that Google OAuth is not connected and that local/demo login is disabled. It was not imported as an active login component.

## Safety
Do not deploy these UI references or apply the historical migration by path alone. First reconcile them with the current target application's schema, auth provider, membership model, permissions and tests.
