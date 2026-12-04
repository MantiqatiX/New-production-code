-- Migration 013: expose API-key metadata without exposing key verifiers.
-- The browser may list and revoke keys, but cannot read hashes or create
-- arbitrary verifiers. Creation stays behind the authenticated server route.

DROP POLICY IF EXISTS "Owners and admins create api keys" ON public.api_keys;

REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public.api_keys
  FROM PUBLIC, anon, authenticated;

-- A prior migration may have granted column-level INSERT on key_hash.
-- Table-level REVOKE does not clear independent column grants, so remove
-- every key-hash column privilege explicitly before granting safe metadata.
REVOKE SELECT (key_hash), INSERT (key_hash), UPDATE (key_hash), REFERENCES (key_hash)
  ON TABLE public.api_keys FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id, org_id, user_id, name, key_prefix, last_used_at,
  expires_at, revoked_at, created_at
) ON TABLE public.api_keys TO authenticated;

-- Browser clients may only perform the one-way revocation transition guarded
-- by the existing BEFORE UPDATE trigger. Key creation and usage writes remain
-- server-only operations using the service role.
GRANT UPDATE (revoked_at) ON TABLE public.api_keys TO authenticated;
GRANT ALL ON TABLE public.api_keys TO service_role;

COMMENT ON COLUMN public.api_keys.key_hash IS
  'Server-side key verifier. Never expose through client SELECT or client writes; key creation is server-only.';

DO $migration$
BEGIN
  IF has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'SELECT')
     OR has_column_privilege('anon', 'public.api_keys', 'key_hash', 'SELECT')
     OR has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'INSERT')
     OR has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'UPDATE') THEN
    RAISE EXCEPTION 'Untrusted roles retain access to API-key verifier hashes';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.api_keys', 'key_prefix', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.api_keys', 'revoked_at', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated role is missing safe API-key metadata or revocation access';
  END IF;

  IF has_table_privilege('authenticated', 'public.api_keys', 'INSERT')
     OR has_table_privilege('authenticated', 'public.api_keys', 'DELETE')
     OR has_table_privilege('anon', 'public.api_keys', 'SELECT') THEN
    RAISE EXCEPTION 'Browser roles retain forbidden API-key table privileges';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.api_keys', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'DELETE') THEN
    RAISE EXCEPTION 'Service role is missing required API-key management privileges';
  END IF;
END;
$migration$;
