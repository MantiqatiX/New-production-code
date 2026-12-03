-- Migration 011: make webhook endpoints and signing secrets server-only.
-- The original organization-admin RLS policy exposed the secret column via
-- PostgREST. No browser role should read or mutate webhook registrations.

DROP POLICY IF EXISTS "Admins manage webhooks" ON public.webhooks;

REVOKE ALL PRIVILEGES ON TABLE public.webhooks
  FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.webhooks TO service_role;

COMMENT ON TABLE public.webhooks IS
  'Server-managed outbound webhook registrations. Signing secrets must never be returned to browser clients.';

DO $migration$
BEGIN
  IF has_table_privilege('anon', 'public.webhooks', 'SELECT')
     OR has_table_privilege('anon', 'public.webhooks', 'INSERT')
     OR has_table_privilege('anon', 'public.webhooks', 'UPDATE')
     OR has_table_privilege('anon', 'public.webhooks', 'DELETE')
     OR has_table_privilege('authenticated', 'public.webhooks', 'SELECT')
     OR has_table_privilege('authenticated', 'public.webhooks', 'INSERT')
     OR has_table_privilege('authenticated', 'public.webhooks', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.webhooks', 'DELETE') THEN
    RAISE EXCEPTION 'Untrusted roles retain direct access to webhook registrations or signing secrets';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.webhooks', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.webhooks', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.webhooks', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.webhooks', 'DELETE') THEN
    RAISE EXCEPTION 'Service role is missing a required webhook management privilege';
  END IF;
END;
$migration$;
