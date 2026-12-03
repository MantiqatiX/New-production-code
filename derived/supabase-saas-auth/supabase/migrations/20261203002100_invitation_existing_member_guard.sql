-- Migration 021: Do not consume invitations for users already in the organization.
-- A duplicate membership must not silently turn a valid invitation into a
-- successful acceptance while leaving the user's existing role unchanged.

CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_invitation public.invitations%ROWTYPE;
  v_existing_role TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF invite_token IS NULL OR length(invite_token) < 32 OR length(invite_token) > 128 THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  SELECT email
    INTO v_user_email
    FROM auth.users
   WHERE id = v_user_id;

  IF v_user_email IS NULL THEN
    RETURN jsonb_build_object('error', 'account_email_unavailable');
  END IF;

  SELECT *
    INTO v_invitation
    FROM public.invitations
   WHERE token = invite_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  IF v_invitation.accepted_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'invitation_already_used');
  END IF;

  IF v_invitation.expires_at IS NULL OR v_invitation.expires_at <= now() THEN
    RETURN jsonb_build_object('error', 'invitation_expired');
  END IF;

  IF lower(v_invitation.email) <> lower(v_user_email) THEN
    RETURN jsonb_build_object('error', 'invitation_email_mismatch');
  END IF;

  IF v_invitation.role NOT IN ('admin', 'member', 'viewer') THEN
    RETURN jsonb_build_object('error', 'invalid_invitation_role');
  END IF;

  SELECT role
    INTO v_existing_role
    FROM public.organization_members
   WHERE org_id = v_invitation.org_id
     AND user_id = v_user_id
   FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object('error', 'already_member');
  END IF;

  -- Handle a concurrent membership insert without consuming the invitation.
  BEGIN
    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (v_invitation.org_id, v_user_id, v_invitation.role);
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object('error', 'already_member');
  END;

  -- Ensure legacy users and invite-created accounts both have a profile,
  -- and mark onboarding complete because the invite has supplied membership.
  INSERT INTO public.profiles (id, email, full_name, avatar_url, onboarding_completed)
  SELECT
    id,
    email,
    raw_user_meta_data ->> 'full_name',
    raw_user_meta_data ->> 'avatar_url',
    TRUE
  FROM auth.users
  WHERE id = v_user_id
  ON CONFLICT (id) DO UPDATE
    SET onboarding_completed = TRUE;

  UPDATE public.invitations
     SET accepted_at = now()
   WHERE id = v_invitation.id
     AND accepted_at IS NULL;

  RETURN jsonb_build_object('org_id', v_invitation.org_id);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;
