-- Run against the derived starter DB after migrations 001-008.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/006_security_contract.sql

DO $$
DECLARE
  _policy_count INTEGER;
BEGIN
  IF to_regprocedure('public.create_organization_with_owner(text)') IS NULL THEN
    RAISE EXCEPTION 'Missing create_organization_with_owner(text)';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'stripe_webhook_events'
       AND column_name = 'processing_started_at'
  ) THEN
    RAISE EXCEPTION 'Missing Stripe webhook processing lease column';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'organization_members_profile_id_fkey'
       AND conrelid = 'public.organization_members'::regclass
  ) THEN
    RAISE EXCEPTION 'Missing public profile relationship for organization members';
  END IF;

  SELECT count(*) INTO _policy_count
    FROM pg_policies
   WHERE schemaname = 'public'
     AND tablename = 'organization_members'
     AND policyname IN (
       'org_members: same org read',
       'org_members: owner or admin insert',
       'org_members: owner or admin update',
       'org_members: owner or admin delete'
     );

  IF _policy_count <> 4 THEN
    RAISE EXCEPTION 'Expected four scoped organization member policies; got %', _policy_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = 'notifications'
       AND policyname = 'notifications: own'
  ) THEN
    RAISE EXCEPTION 'Broad notifications FOR ALL policy must be removed';
  END IF;

  -- Custom tenant helpers live in the internal private schema, never in auth.
  IF to_regprocedure('private.user_org_ids()') IS NULL
     OR to_regprocedure('private.user_org_role(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Missing private tenant authorization helpers';
  END IF;

  IF to_regprocedure('auth.user_org_ids()') IS NOT NULL
     OR to_regprocedure('auth.user_org_role(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'Custom tenant helpers must not be installed in Supabase-managed auth schema';
  END IF;

  IF NOT has_schema_privilege('authenticated', 'private', 'USAGE')
     OR has_schema_privilege('anon', 'private', 'USAGE') THEN
    RAISE EXCEPTION 'Private schema usage grants are not least-privilege';
  END IF;

  IF NOT has_function_privilege('authenticated', 'private.user_org_ids()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'private.user_org_role(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated RLS callers cannot execute private tenant helpers';
  END IF;

  IF has_function_privilege('anon', 'private.user_org_ids()', 'EXECUTE')
     OR has_function_privilege('anon', 'private.user_org_role(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous callers can execute private tenant helpers';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.log_audit_event(uuid,uuid,text,text,text,jsonb)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Authenticated role must not execute privileged audit function';
  END IF;
END;
$$;
