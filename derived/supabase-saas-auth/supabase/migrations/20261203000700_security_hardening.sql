-- Migration 007: Harden SECURITY DEFINER execution and API-key revocation.
-- Every SECURITY DEFINER function uses a fixed search_path. Sensitive audit
-- insertion is restricted to the service role.

ALTER FUNCTION public.set_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION app_private.user_org_ids() SET search_path = public, pg_temp;
ALTER FUNCTION app_private.user_org_role(UUID) SET search_path = public, pg_temp;
ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_temp;
ALTER FUNCTION public.notify_new_member() SET search_path = public, pg_temp;
ALTER FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB)
  SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB) FROM anon;
REVOKE ALL ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_api_key_mutation_except_revocation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (to_jsonb(NEW) - 'revoked_at') IS DISTINCT FROM (to_jsonb(OLD) - 'revoked_at') THEN
    RAISE EXCEPTION 'API key fields are immutable; only revocation is allowed'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'An API key revocation cannot be reversed'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
    NEW.revoked_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_api_keys_revoke_only ON public.api_keys;
CREATE TRIGGER tr_api_keys_revoke_only
  BEFORE UPDATE ON public.api_keys
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_api_key_mutation_except_revocation();
