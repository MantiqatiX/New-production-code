-- Migration 026: Allow server-side API-key last-used tracking without weakening key immutability.
-- Browser roles may only revoke keys. The trusted service_role may additionally
-- update last_used_at after successfully authenticating a presented API key.

GRANT UPDATE (last_used_at) ON TABLE public.api_keys TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_api_key_mutation_except_revocation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- No identity, tenant, credential, creator, expiry or metadata field may
  -- change through UPDATE. last_used_at is a separately guarded server field.
  IF (to_jsonb(NEW) - ARRAY['revoked_at', 'last_used_at'])
     IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['revoked_at', 'last_used_at']) THEN
    RAISE EXCEPTION 'API key fields are immutable; only revocation and trusted usage tracking are allowed'
      USING ERRCODE = '42501';
  END IF;

  -- Only the server's service_role may update last_used_at. Do not allow usage
  -- updates to revive or mutate a key in the same statement that revokes it.
  IF NEW.last_used_at IS DISTINCT FROM OLD.last_used_at
     AND (current_user <> 'service_role' OR NEW.revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Only service_role may update API key usage metadata'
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

COMMENT ON FUNCTION public.prevent_api_key_mutation_except_revocation() IS
  'API keys are immutable except for authenticated revocation and service_role-only last_used_at tracking.';
