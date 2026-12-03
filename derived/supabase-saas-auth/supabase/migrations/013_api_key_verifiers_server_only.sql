-- Migration 013: expose API-key metadata without exposing key verifiers.
-- The browser may list keys and see a prefix, but the hashed verifier remains
-- server-only. Creation and revocation are constrained to their allowed columns.

REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public.api_keys
  FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id, org_id, user_id, name, key_prefix, last_used_at,
  expires_at, revoked_at, created_at
) ON TABLE public.api_keys TO authenticated;

GRANT INSERT (org_id, user_id, name, key_hash, key_prefix, expires_at)
  ON TABLE public.api_keys TO authenticated;

GRANT UPDATE (revoked_at) ON TABLE public.api_keys TO authenticated;
GRANT ALL ON TABLE public.api_keys TO service_role;

COMMENT ON COLUMN public.api_keys.key_hash IS
  'Server-side key verifier. Never expose through client SELECT; only safe key metadata is selectable.';

DO $migration$
BEGIN
  IF has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'SELECT')
     OR has_column_privilege('anon', 'public.api_keys', 'key_hash', 'SELECT') THEN
    RAISE EXCEPTION 'Untrusted roles can read API-key verifier hashes';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.api_keys', 'key_prefix', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated role is missing safe API-key metadata access';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.api_keys', 'revoked_at', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'UPDATE') THEN
    RAISE EXCEPTION 'API-key UPDATE grants do not enforce revocation-only mutation';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.api_keys', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'UPDATE') THEN
    RAISE EXCEPTION 'Service role is missing required API-key management privileges';
  END IF;
END;
$migration$;
