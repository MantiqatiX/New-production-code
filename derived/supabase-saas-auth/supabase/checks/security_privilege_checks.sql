-- Run manually in the Supabase SQL Editor after applying migrations 001 and 003-015.
-- Raises an exception if a sensitive privilege regresses.

DO $$
BEGIN
  IF has_column_privilege('authenticated', 'public.invitations', 'token', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role can read public.invitations.token';
  END IF;

  IF has_column_privilege('anon', 'public.invitations', 'token', 'SELECT') THEN
    RAISE EXCEPTION 'anon role can read public.invitations.token';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.invitations', 'id', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role lost SELECT access to public.invitations.id';
  END IF;

  IF has_column_privilege('authenticated', 'public.webhooks', 'secret', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role can read public.webhooks.secret';
  END IF;

  IF has_column_privilege('anon', 'public.webhooks', 'secret', 'SELECT') THEN
    RAISE EXCEPTION 'anon role can read public.webhooks.secret';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.webhooks', 'url', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role lost SELECT access to public.webhooks.url';
  END IF;

  IF has_column_privilege('authenticated', 'public.organizations', 'plan', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role can update the billing-controlled organizations.plan column';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.organizations', 'name', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role lost UPDATE access to organizations.name';
  END IF;

  IF has_function_privilege('anon', 'public.accept_invitation(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon role can execute public.accept_invitation(text)';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.accept_invitation(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated role cannot execute public.accept_invitation(text)';
  END IF;
END;
$$;
