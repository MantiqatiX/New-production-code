-- Migration 012: Constrain invitation roles and keep webhook signing secrets server-only.
-- Apply after migrations 001-011.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'invitations_role_allowed_check'
       AND conrelid = 'public.invitations'::regclass
  ) THEN
    -- NOT VALID preserves existing rows for manual review while enforcing the
    -- allowed role set for every new or updated invitation.
    ALTER TABLE public.invitations
      ADD CONSTRAINT invitations_role_allowed_check
      CHECK (role IN ('admin', 'member', 'viewer'))
      NOT VALID;
  END IF;
END;
$$;

-- The original webhooks table policy allows organization admins to manage rows.
-- Remove table-wide SELECT so clients cannot fetch the signing secret. Grant
-- only the non-secret columns required for an endpoint listing. Trusted
-- server-side code using service_role retains its server-only access.
REVOKE SELECT ON TABLE public.webhooks FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  org_id,
  url,
  events,
  enabled,
  last_fired_at,
  created_at
) ON TABLE public.webhooks TO authenticated;

COMMENT ON COLUMN public.webhooks.secret IS
  'Server-managed webhook signing secret. Never expose this column to browser clients.';
