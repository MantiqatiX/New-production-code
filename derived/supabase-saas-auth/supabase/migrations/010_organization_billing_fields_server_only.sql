-- Migration 010: keep organization billing state server-managed.
-- Organization members may edit public business profile fields, but cannot
-- change plan, identity, or billing-controlled metadata through PostgREST.

-- Remove any inherited table-level UPDATE grant (including PUBLIC grants),
-- then grant only the profile columns the dashboard is expected to edit.
REVOKE UPDATE ON TABLE public.organizations FROM PUBLIC, anon, authenticated;
GRANT UPDATE (name, slug, logo_url)
  ON TABLE public.organizations TO authenticated;

COMMENT ON COLUMN public.organizations.plan IS
  'Server-managed subscription plan; never writable by anon or authenticated clients.';

-- Fail the migration if a broad grant remains or the allowed profile fields
-- are not writable by authenticated organization admins/owners.
DO $migration$
BEGIN
  IF has_table_privilege('anon', 'public.organizations', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.organizations', 'UPDATE') THEN
    RAISE EXCEPTION 'Organization UPDATE must not be granted at table level';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.organizations', 'name', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.organizations', 'slug', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.organizations', 'logo_url', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated users are missing allowed organization profile column grants';
  END IF;

  IF has_column_privilege('anon', 'public.organizations', 'name', 'UPDATE')
     OR has_column_privilege('anon', 'public.organizations', 'slug', 'UPDATE')
     OR has_column_privilege('anon', 'public.organizations', 'logo_url', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.organizations', 'plan', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.organizations', 'id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.organizations', 'created_at', 'UPDATE') THEN
    RAISE EXCEPTION 'Organization sensitive columns remain writable by untrusted clients';
  END IF;
END;
$migration$;
