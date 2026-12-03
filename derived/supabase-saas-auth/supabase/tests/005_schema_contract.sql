-- Run against a disposable/test database after supabase db reset.
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/005_schema_contract.sql
--
-- These are schema/security contract assertions. They do not replace
-- authenticated multi-tenant integration tests or Stripe webhook replay tests.

DO $$
DECLARE
  _function_oid OID;
  _function_config TEXT[];
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'org_id'
  ) THEN
    RAISE EXCEPTION 'Missing notifications.org_id';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'body'
  ) THEN
    RAISE EXCEPTION 'Missing notifications.body';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'read_at'
  ) THEN
    RAISE EXCEPTION 'Missing notifications.read_at';
  END IF;

  _function_oid := to_regprocedure('public.accept_invitation(text)');
  IF _function_oid IS NULL THEN
    RAISE EXCEPTION 'Missing public.accept_invitation(text)';
  END IF;

  SELECT proconfig INTO _function_config
    FROM pg_proc
   WHERE oid = _function_oid;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = _function_oid AND prosecdef = true
  ) THEN
    RAISE EXCEPTION 'accept_invitation must be SECURITY DEFINER';
  END IF;

  IF NOT coalesce(_function_config @> ARRAY['search_path=public'], false) THEN
    RAISE EXCEPTION 'accept_invitation must pin search_path';
  END IF;

  IF NOT has_function_privilege('authenticated', _function_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated role must be able to execute accept_invitation';
  END IF;

  IF has_function_privilege('anon', _function_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'anon role must not be able to execute accept_invitation';
  END IF;

  IF has_function_privilege('public', _function_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'PUBLIC must not be able to execute accept_invitation';
  END IF;

  IF to_regclass('public.stripe_webhook_events') IS NULL THEN
    RAISE EXCEPTION 'Missing public.stripe_webhook_events';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.stripe_webhook_events'::regclass AND relrowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS must be enabled on stripe_webhook_events';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'stripe_webhook_events'
  ) THEN
    RAISE EXCEPTION 'stripe_webhook_events must not expose client RLS policies';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.organization_members'::regclass
      AND tgname = 'on_member_joined'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Missing organization member notification trigger';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.api_keys'::regclass
      AND tgname = 'tr_guard_api_key_updates'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Missing API key update guard trigger';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.subscriptions'::regclass
      AND conname = 'subscriptions_status_check'
  ) THEN
    RAISE EXCEPTION 'Missing normalized subscription status constraint';
  END IF;
END;
$$;
