-- Migration 016: Restrict invitation and API-key writes to the intended columns.
-- RLS still determines which organization rows the caller may mutate.

REVOKE INSERT, UPDATE ON TABLE public.invitations
  FROM PUBLIC, anon, authenticated;

-- Invitation creation may set only the recipient, tenant, role and inviter.
-- The token, ID, accepted_at and expiry fields remain database-controlled.
GRANT INSERT (org_id, email, role, invited_by)
  ON TABLE public.invitations TO authenticated;

-- A pending invitation may be reissued with a different role or inviter.
-- Token, tenant, email, accepted_at and expiry are not browser-writable.
GRANT UPDATE (role, invited_by)
  ON TABLE public.invitations TO authenticated;

REVOKE UPDATE, DELETE ON TABLE public.api_keys
  FROM PUBLIC, anon, authenticated;

-- RLS controls which owned/authorized key can be revoked; column grants ensure
-- clients cannot rewrite the key hash, tenant, creator, prefix or expiry.
GRANT UPDATE (revoked_at)
  ON TABLE public.api_keys TO authenticated;
