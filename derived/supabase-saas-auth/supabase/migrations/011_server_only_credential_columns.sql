-- Migration 011: keep credential verifiers and webhook signing secrets out of client queries.
-- API-key metadata can be listed by an authenticated tenant member, but the
-- key hash is a server-side verifier and must never be selected by a browser.
-- Webhook signing secrets are server-managed; clients may only read endpoint metadata.

-- API keys: safe metadata SELECT, constrained INSERT, and revocation-only UPDATE.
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

-- Remove the broad webhook FOR ALL policy. Only safe metadata is readable;
-- creation, secret rotation, delivery and deletion must use trusted server code.
DROP POLICY IF EXISTS "Admins manage webhooks" ON public.webhooks;
DROP POLICY IF EXISTS "webhooks: admins read metadata" ON public.webhooks;

CREATE POLICY "webhooks: admins read metadata"
  ON public.webhooks FOR SELECT
  USING (private.user_org_role(org_id) IN ('owner', 'admin'));

REVOKE ALL ON TABLE public.webhooks FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, org_id, url, events, enabled, last_fired_at, created_at
) ON TABLE public.webhooks TO authenticated;
GRANT ALL ON TABLE public.webhooks TO service_role;

COMMENT ON COLUMN public.api_keys.key_hash IS
  'Server-side key verifier. Never expose through client SELECT; only safe key metadata is selectable.';
COMMENT ON COLUMN public.webhooks.secret IS
  'Server-managed webhook signing secret. Store encrypted by the application/KMS layer and never expose through client SELECT.';
