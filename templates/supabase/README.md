# Supabase Integration Template

Supabase is an optional backend choice, not a requirement for every project.

## Included example

- `migrations/0001_profiles.sql` creates a minimal profile table linked to `auth.users`, enables RLS and adds owner-only select/insert/update policies.
- `.env.example` documents the URL and key boundaries.

The migration is an illustrative starting point, not a universal user schema. Review it against the target project's identity model, grants, data retention and tenant requirements before applying it.

## Before implementation

- Separate development, staging and production projects.
- Apply schema changes through reviewed migrations.
- Enable RLS on every table exposed through client-accessible APIs.
- Write explicit policies for each operation, role and tenant.
- Test cross-user and cross-tenant access attempts.
- Keep the service-role key server-side only; it bypasses RLS.
- Restrict Auth redirect URLs and configure email/OAuth providers.
- Configure backups, retention and restore procedures appropriate to the plan.

## Verification

Test signup, login, logout, password recovery, session refresh, authorization, RLS, storage policies and database migrations. Never treat a successful frontend login as proof that database access is secure.

Official documentation: https://supabase.com/docs
