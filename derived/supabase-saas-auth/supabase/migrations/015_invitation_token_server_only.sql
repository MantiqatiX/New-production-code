-- Migration 015: Keep invitation bearer tokens out of browser-readable columns.
-- Invitation pages and email delivery retrieve tokens only through server code.
-- Authenticated admins retain access to the non-secret invitation fields under RLS.

REVOKE SELECT ON TABLE public.invitations FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  org_id,
  email,
  role,
  invited_by,
  accepted_at,
  expires_at,
  created_at
) ON TABLE public.invitations TO authenticated;

COMMENT ON COLUMN public.invitations.token IS
  'Bearer token used to accept an invitation. Read only by trusted server-side code.';
