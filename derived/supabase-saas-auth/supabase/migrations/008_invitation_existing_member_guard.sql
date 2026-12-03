-- Migration 008: preserve pending invitations for users who are already members.
-- This is an additive correction to the canonical accept_invitation RPC in
-- 005_security_consistency.sql. Do not duplicate the notification or API-key
-- guards already installed by migrations 005 and 006 or tenant guards in 007.

CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _user_id UUID := auth.uid();
  _email TEXT;
  _email_confirmed_at TIMESTAMPTZ;
  _invite public.invitations%ROWTYPE;
  _inserted_user_id UUID;
BEGIN
  IF _user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF invite_token IS NULL OR invite_token !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  -- Read the canonical account email from auth.users, not user-editable
  -- user_metadata. Confirmation requirements are enforced separately.
  SELECT lower(btrim(u.email)), u.email_confirmed_at
    INTO _email, _email_confirmed_at
    FROM auth.users AS u
   WHERE u.id = _user_id;

  IF _email IS NULL OR _email = '' THEN
    RETURN jsonb_build_object('error', 'invitation_email_unavailable');
  END IF;

  IF _email_confirmed_at IS NULL THEN
    RETURN jsonb_build_object('error', 'email_not_verified');
  END IF;

  SELECT i.*
    INTO _invite
    FROM public.invitations AS i
   WHERE i.token = invite_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  IF lower(btrim(_invite.email)) <> _email THEN
    RETURN jsonb_build_object('error', 'invitation_email_mismatch');
  END IF;

  -- A consumed token is idempotent only for the member it created. If the
  -- member has since been removed, the single-use token cannot recreate them.
  IF _invite.accepted_at IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
        FROM public.organization_members AS om
       WHERE om.org_id = _invite.org_id
         AND om.user_id = _user_id
    ) THEN
      RETURN jsonb_build_object(
        'org_id', _invite.org_id,
        'already_member', true
      );
    END IF;

    RETURN jsonb_build_object('error', 'invitation_already_used');
  END IF;

  IF _invite.expires_at IS NULL OR _invite.expires_at <= now() THEN
    RETURN jsonb_build_object('error', 'invitation_expired');
  END IF;

  IF _invite.role NOT IN ('admin', 'member', 'viewer') THEN
    RETURN jsonb_build_object('error', 'invalid_invitation_role');
  END IF;

  -- Do not consume a pending invite when the user already has membership
  -- through another path. Keep the invitation available for its intended
  -- lifecycle (expiry, cancellation, or administrative review).
  IF EXISTS (
    SELECT 1
      FROM public.organization_members AS om
     WHERE om.org_id = _invite.org_id
       AND om.user_id = _user_id
  ) THEN
    RETURN jsonb_build_object(
      'org_id', _invite.org_id,
      'already_member', true
    );
  END IF;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (_invite.org_id, _user_id, _invite.role)
  ON CONFLICT (org_id, user_id) DO NOTHING
  RETURNING user_id INTO _inserted_user_id;

  -- A concurrent membership creator may win after the check above. In that
  -- case keep the invitation pending instead of silently consuming it.
  IF _inserted_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'org_id', _invite.org_id,
      'already_member', true
    );
  END IF;

  UPDATE public.invitations
     SET accepted_at = now()
   WHERE id = _invite.id
     AND accepted_at IS NULL;

  RETURN jsonb_build_object(
    'org_id', _invite.org_id,
    'already_member', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;

COMMENT ON FUNCTION public.accept_invitation(TEXT) IS
  'Atomically accepts an invitation for the matching auth.users email; existing members do not consume pending invitations.';
