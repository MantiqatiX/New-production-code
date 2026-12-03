-- Migration 021: Keep stored API-key digests server-only.
-- The application returns the raw key once and only reads safe metadata later.
-- Browser clients must never be able to retrieve the stored digest.

REVOKE SELECT ON TABLE public.api_keys
  FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  org_id,
  user_id,
  name,
  key_prefix,
  last_used_at,
  expires_at,
  revoked_at,
  created_at
) ON TABLE public.api_keys TO authenticated;

COMMENT ON COLUMN public.api_keys.key_hash IS
  'Server-side SHA-256 digest. Never expose this column to browser clients.';
