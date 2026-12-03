-- Run against a disposable/test database after supabase db reset.
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/005_schema_contract.sql

DO $$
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

  IF to_regprocedure('public.accept_invitation(text)') IS NULL THEN
    RAISE EXCEPTION 'Missing public.accept_invitation(text)';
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
END;
$$;
