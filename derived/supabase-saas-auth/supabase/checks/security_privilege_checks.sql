-- Run against a disposable local database after applying the full timestamped migration chain.
-- CLI v3 example: supabase db query --file supabase/checks/security_privilege_checks.sql
-- Raises an exception if a sensitive privilege regresses.

DO $$
DECLARE
  v_table_name TEXT;
  v_rls_enabled BOOLEAN;
BEGIN
  IF NOT has_schema_privilege('authenticated', 'app_private', 'USAGE') THEN
    RAISE EXCEPTION 'authenticated role cannot use the app_private RLS helper schema';
  END IF;

  IF has_schema_privilege('anon', 'app_private', 'USAGE') THEN
    RAISE EXCEPTION 'anon role can access the app_private RLS helper schema';
  END IF;

  IF NOT has_function_privilege('authenticated', 'app_private.user_org_ids()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'app_private.user_org_role(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated role cannot execute the RLS helper functions';
  END IF;

  IF has_function_privilege('anon', 'app_private.user_org_ids()', 'EXECUTE')
     OR has_function_privilege('anon', 'app_private.user_org_role(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon role can execute the RLS helper functions';
  END IF;

  FOREACH v_table_name IN ARRAY ARRAY[
    'profiles',
    'organizations',
    'organization_members',
    'invitations',
    'subscriptions',
    'notifications',
    'api_keys',
    'webhooks',
    'audit_logs'
  ]
  LOOP
    SELECT relrowsecurity
      INTO v_rls_enabled
      FROM pg_class
     WHERE oid = to_regclass('public.' || v_table_name);

    IF v_rls_enabled IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION 'Row Level Security is not enabled on public.%', v_table_name;
    END IF;
  END LOOP;

  IF has_column_privilege('authenticated', 'public.invitations', 'token', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role can read public.invitations.token';
  END IF;

  IF has_column_privilege('anon', 'public.invitations', 'token', 'SELECT') THEN
    RAISE EXCEPTION 'anon role can read public.invitations.token';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.invitations', 'id', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role lost SELECT access to public.invitations.id';
  END IF;
  
  IF has_column_privilege('authenticated', 'public.invitations', 'token', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.invitations', 'accepted_at', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role can mutate protected invitation fields';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.invitations', 'role', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role cannot update a pending invitation role';
  END IF;

  IF has_column_privilege('authenticated', 'public.invitations', 'token', 'INSERT')
     OR has_column_privilege('authenticated', 'public.invitations', 'accepted_at', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated role can set database-controlled invitation fields';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.invitations', 'org_id', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated role cannot create an invitation for an authorized organization';
  END IF;

  IF has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.api_keys', 'org_id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.api_keys', 'user_id', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role can rewrite protected API key fields';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.api_keys', 'revoked_at', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role cannot revoke an API key';
  END IF;

  IF has_table_privilege('authenticated', 'public.api_keys', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated role can hard-delete API key records instead of revoking them';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_trigger
     WHERE tgname = 'tr_api_keys_revoke_only'
       AND tgrelid = 'public.api_keys'::regclass
       AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'API key immutability/revocation trigger is missing';
  END IF;

  IF has_column_privilege('authenticated', 'public.profiles', 'onboarding_completed', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'email', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'id', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role can mutate protected profile fields';
  END IF;
  
  IF has_column_privilege('authenticated', 'public.profiles', 'id', 'INSERT')
     OR has_table_privilege('authenticated', 'public.profiles', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated role can directly create or delete profile rows';
  END IF;

  IF has_column_privilege('authenticated', 'public.notifications', 'title', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.notifications', 'message', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.notifications', 'data', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.notifications', 'INSERT')
     OR has_table_privilege('authenticated', 'public.notifications', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated role can modify notification content or create/delete notifications';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.notifications', 'read', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role cannot mark its notifications as read';
  END IF;

  IF has_function_privilege('anon', 'public.log_audit_event(uuid,uuid,text,text,text,jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.log_audit_event(uuid,uuid,text,text,text,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'untrusted roles can execute the audit insertion function';
  END IF;

  IF NOT has_function_privilege('service_role', 'public.log_audit_event(uuid,uuid,text,text,text,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role cannot execute the audit insertion function';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated role cannot update its profile display name';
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

  IF has_function_privilege('anon', 'public.create_organization(text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon role can execute public.create_organization(text,text)';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.create_organization(text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated role cannot execute public.create_organization(text,text)';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_trigger
     WHERE tgname = 'tr_complete_profile_on_organization_membership'
       AND tgrelid = 'public.organization_members'::regclass
       AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'organization membership onboarding completion trigger is missing';
  END IF;

  IF position(
       'already_member'
       IN pg_get_functiondef('public.accept_invitation(text)'::regprocedure)
     ) = 0 THEN
    RAISE EXCEPTION 'accept_invitation does not protect pending invitations for existing members';
  END IF;

  IF position(
       'UPDATE public.organizations'
       IN pg_get_functiondef('public.guard_organization_membership_mutation()'::regprocedure)
     ) = 0 THEN
    RAISE EXCEPTION 'owner removal guard does not serialize through the organization row';
  END IF;

  -- Trigger functions are implementation details, not callable RPC endpoints.
  IF has_function_privilege('anon', 'public.set_updated_at()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.set_updated_at()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.notify_new_member()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.notify_new_member()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.sync_notification_compat_fields()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.sync_notification_compat_fields()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.prevent_api_key_mutation_except_revocation()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.prevent_api_key_mutation_except_revocation()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.guard_organization_membership_mutation()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.guard_organization_membership_mutation()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.complete_profile_on_organization_membership()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.complete_profile_on_organization_membership()', 'EXECUTE') THEN
    RAISE EXCEPTION 'An untrusted role can directly execute a trigger-only function';
  END IF;
END;
$$;
