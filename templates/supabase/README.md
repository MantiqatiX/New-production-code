# Supabase Integration Guide

Supabase is an optional backend choice, not a requirement for every project.

## Before implementation

- Separate development, staging and production projects.
- Apply schema changes through reviewed migrations.
- Enable Row Level Security (RLS) on tables exposed through client-accessible APIs.
- Write explicit policies for each operation and role.
- Test cross-user and cross-tenant access attempts.
- Keep the service-role key server-side only; it bypasses RLS.
- Restrict Auth redirect URLs and configure email/OAuth providers.
- Configure backups, retention and restore procedures appropriate to the plan.

## Verification

Test signup, login, logout, password recovery, session refresh, authorization, RLS, storage policies and database migrations. Never treat a successful frontend login as proof that database access is secure.

Official documentation: https://supabase.com/docs
