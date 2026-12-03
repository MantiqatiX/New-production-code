-- Migration 029: Explicit least-privilege scopes for machine API keys.
-- Existing credentials retain only the safe identity:read reference scope.

ALTER TABLE public.api_keys
  ADD COLUMN IF NOT EXISTS scopes TEXT[] NOT NULL DEFAULT ARRAY['identity:read']::TEXT[];

ALTER TABLE public.api_keys
  DROP CONSTRAINT IF EXISTS api_keys_scopes_allowed;

ALTER TABLE public.api_keys
  ADD CONSTRAINT api_keys_scopes_allowed
  CHECK (
    cardinality(scopes) BETWEEN 1 AND 4
    AND scopes <@ ARRAY[
      'identity:read',
      'team:read',
      'billing:read',
      'api_keys:manage'
    ]::TEXT[]
  );

-- Scopes are visible to authorized organization members and may be supplied
-- only during key creation. They cannot be changed after creation.
GRANT SELECT (scopes) ON TABLE public.api_keys TO authenticated;
GRANT INSERT (scopes) ON TABLE public.api_keys TO authenticated;
REVOKE UPDATE (scopes) ON TABLE public.api_keys FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.api_keys.scopes IS
  'Least-privilege API scopes. Only identity:read is needed by the whoami reference endpoint.';
