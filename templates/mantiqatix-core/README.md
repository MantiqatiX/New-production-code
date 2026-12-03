# MantiqatiX Core Integration Reference

This folder contains a staged source-backed import from the connected MantiqatiX repositories.

## Included

- Environment-only Supabase browser client; the source Production URL, project reference and publishable key were deliberately removed.
- Copied owner-portal client with OTP request/verification, session revalidation, active membership lookup and server-side platform-admin lookup.
- Copied `catalog-admin` and `public-catalog-directory` Supabase Edge Functions plus their directly imported shared helpers.
- Helper tests and a reference-only historical price-version migration.

## Configure

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The client stays unconfigured if either is absent. Only publishable/anon keys belong in browser code; never expose service-role or `sb_secret_*` keys.

## Security boundaries

- Validate identity with `auth.getUser()`; reject anonymous sessions for owner/admin tools.
- Resolve business access from active `user_memberships`; resolve platform-admin authority through the server-side `mnty_can_platform_admin` contract. Never trust browser-supplied roles or localStorage for authorization.
- Keep service-role credentials in Supabase Edge Function secrets only.
- The directory function is read-only and filters public output. Its source origin allow-list is platform-specific and must be reviewed before deploying elsewhere.
- The included migration is reference-only and must not be run automatically. The source contract marks catalogue price writes as blocked pending a separate release gate.
- No Production DB, Auth, RLS, Storage, secrets or deployed Edge Functions were changed by this import.

## Scope

This is an integration starter, not a complete standalone MantiqatiX product. TypeScript modules and Edge Functions require the target app's full schema, environment, tests and deployment review before use.

Run helper tests with `npm test`.
