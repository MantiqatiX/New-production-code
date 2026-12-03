# P2 — Supabase SaaS Derived Starter Validation

**Scope:** `derived/supabase-saas-auth/` only.
**Change:** migration `005_p2_integrity_hardening.sql`.
**Upstream preservation:** `external-vendor/supabase-saas-auth/` remains untouched.
**Production impact:** none. This change has not been applied to any live Supabase project.

## Included changes

1. Adds the missing `public.accept_invitation(text)` RPC. It requires an authenticated user with a verified email, locks the invitation row, validates the token, expiry, invited email and permitted role, creates the membership and consumes the invitation in one transaction.
2. Adds the missing nullable `notifications.org_id` foreign-key column and index, then repairs the member-join trigger to write the canonical columns (`user_id`, `org_id`, `type`, `title`, `body`, `data`) rather than the nonexistent `message` column.
3. Aligns the subscriptions status CHECK constraint with the Stripe webhook allow-list: `trialing`, `active`, `past_due`, `canceled`, `incomplete`, `incomplete_expired`, `unpaid`, and `paused`.
4. Adds a database trigger that prevents API-key identity, ownership, hash, prefix, expiry and usage metadata from being changed through the revocation update path. Revocation is one-way.
5. Replaces the RLS helper and signup trigger functions with fixed search paths and explicit table references; limits execution of the RLS helper and invitation RPC functions.

## Required verification before reuse

Run only against a disposable Supabase project or local Supabase stack first.

### Migration and schema

- Apply migrations 001 through 005 in order.
- Confirm the migration completes without errors.
- Confirm `public.accept_invitation(text)` exists and execute is granted to `authenticated`, not `anon` or `PUBLIC`.
- Confirm the notification trigger inserts successfully with `org_id` and `body`.
- Confirm the subscriptions CHECK constraint accepts every status listed above and rejects an arbitrary status.

### Invitation regression cases

- Unauthenticated call returns `unauthorized`.
- Unknown token returns `invalid_invitation`.
- Expired token returns `invitation_expired`.
- Unverified email returns `email_not_verified`.
- Authenticated email that differs from the invite returns `email_mismatch`.
- Valid matching invitation creates exactly one membership and sets `accepted_at`.
- Replaying the same token does not create a second membership and returns `invitation_already_used`.
- Invalid invitation roles, including an invitation attempting to grant `owner`, are rejected.
- Anonymous callers cannot execute the invitation RPC.

### Notification regression cases

- Adding a non-owner member writes one notification for each existing owner/admin.
- The notification contains the organization ID in `org_id` and `data`.
- The API returns `message` and `read` aliases derived from `body` and `read_at`.
- A user cannot read or update another user's notifications under RLS.

### API-key regression cases

- Creator or owner can set `revoked_at` once, subject to the existing RLS policy.
- A member cannot revoke another user's key.
- No caller can change `org_id`, `user_id`, `key_hash`, `key_prefix`, `name`, `expires_at`, `last_used_at`, or `created_at` through the update path.
- A revoked key cannot be reactivated by setting `revoked_at` back to NULL.

### Tenant and function security

- Test RLS as owner, admin, member and viewer in separate authenticated sessions.
- Confirm helper functions cannot be shadowed through a caller-controlled search path.
- Inspect function ownership and grants in the target Supabase instance.
- Verify webhook secrets remain encrypted before persistence and are never exposed to client responses; this migration does not implement encryption.

## Current verification state

- GitHub branch contains the migration and this validation record.
- No database migration has been executed.
- No Supabase integration/RLS test has been run.
- No production environment or credentials were accessed.
- Do not mark P2 complete until the disposable-database cases above pass and the CI run is green.


## Automated regression harness added

The PR now includes:

- `supabase/tests/005_p2_integrity_hardening.test.sql` — database assertions for successful invitation acceptance, replay protection, unverified and mismatched email rejection, expiry rejection, organization-scoped notification persistence, anonymous helper behavior, API-key immutability/one-way revocation, and supported/unsupported subscription statuses.
- `.github/workflows/p2-supabase-validation.yml` — starts an ephemeral PostgreSQL 16 service, creates a minimal Supabase Auth compatibility schema, applies migrations 001, 003 and 005, then runs the P2 regression SQL. The harness intentionally applies only migrations 001, 003 and 005 because those provide the schema dependencies for the P2 contracts; it is not a full replay of all derived-starter migrations.

**Harness limitation:** This is an isolated PostgreSQL compatibility test for the P2 migration contract. It is not a full Supabase CLI stack, does not validate Auth server behavior, PostgREST JWT verification, Storage, realtime, Edge Functions, or live project policies. A real disposable Supabase integration/RLS run remains required before production approval.

The workflow was observed queued after the PR update; its result has not yet been confirmed. Do not treat the presence of the workflow or SQL assertions as a passing test result.
