# Derived Supabase SaaS Auth baseline

This folder is a derived working copy of the preserved source snapshot in
`external-vendor/supabase-saas-auth/`. The upstream snapshot is not edited.

- Upstream repository: https://github.com/Edraid/nextjs-supabase-saas-starter
- Pinned source commit: f92b8a894d237bc16d839f13b342e89b9a4a6dc7
- License: see `LICENSE` in this derived copy.
- Source provenance: see `.SOURCE-COMMIT`.

## Changes in this derived copy

1. Adds a database type contract for the tables and RPC used by the application.
2. Adds migration 005 to supply the missing invitation RPC, align notification columns,
   fix the new-member trigger, permit valid Stripe subscription statuses, restrict API-key
   updates to revocation, and add a service-role-only Stripe event ledger.
3. Aligns notification API reads/writes with the database's `body` and `read_at`
   columns while preserving the existing UI response fields.
4. Validates invitation tokens and relies on a row-locked, email-bound database RPC.
5. Enforces a server-side Stripe price allow-list and organization-admin checks for
   both checkout and billing portal creation.
6. Records Stripe webhook events, acknowledges processed duplicates, verifies paid
   checkout state, and rejects unknown price IDs instead of silently assigning a free plan.
7. Updates Next.js 15 dynamic route parameters and explicitly types Supabase cookie writes.

## Apply and validate

From this directory:

```sh
npm install
npm run typecheck
npm run build
supabase db reset
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/005_schema_contract.sql
```

Configure all values from `.env.example` in a local environment. Never commit live
Supabase, Stripe, or email credentials. A build against placeholder environment values
does not validate live authentication, RLS, Stripe, email delivery, backups, or production
deployment.

## Known boundaries

This is a hardening baseline, not a production certification. Before live use, run the
full application test suite against a disposable Supabase project; verify invitation
acceptance and tenant isolation with distinct users; test duplicate and failed Stripe
webhook deliveries; review every RLS policy and SECURITY DEFINER function; and complete
backup/restore and rollback drills. No connection to MantiqatiX is created by this copy.
