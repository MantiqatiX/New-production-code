-- P1 migration 009: tighten invitation identity checks and notification integrity.
-- Applies after migrations 001-008. All changes are in the derived implementation.

-- Read the canonical auth.users email and require a verified email before accepting
-- an organization invitation. A JWT email claim alone is not the source of truth.
CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT;
  v_email_confirmed_at TIMESTAMPTZ;
  v_invite public.invitations%ROWTYPE;
  v_inserted_user_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF invite_token IS NULL OR invite_token !~* '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  SELECT lower(btrim(u.email)), u.email_confirmed_at
    INTO v_email, v_email_confirmed_at
    FROM auth.users AS u
   WHERE u.id = v_user_id;

  IF v_email IS NULL OR v_email = '' THEN
    RETURN jsonb_build_object('error', 'invitation_email_unavailable');
  END IF;

  IF v_email_confirmed_at IS NULL THEN
    RETURN jsonb_build_object('error', 'email_not_verified');
  END IF;

  SELECT i.*
    INTO v_invite
    FROM public.invitations AS i
   WHERE i.token = lower(invite_token)
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  IF lower(btrim(v_invite.email)) <> v_email THEN
    RETURN jsonb_build_object('error', 'invitation_email_mismatch');
  END IF;

  -- A consumed token is idempotent only for the member it created. If access
  -- has since been removed, the single-use token cannot restore membership.
  IF v_invite.accepted_at IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
        FROM public.organization_members AS om
       WHERE om.org_id = v_invite.org_id
         AND om.user_id = v_user_id
    ) THEN
      RETURN jsonb_build_object(
        'org_id', v_invite.org_id,
        'already_member', true
      );
    END IF;
    RETURN jsonb_build_object('error', 'invitation_already_used');
  END IF;

  IF v_invite.expires_at IS NULL OR v_invite.expires_at <= now() THEN
    RETURN jsonb_build_object('error', 'invitation_expired');
  END IF;

  IF v_invite.role NOT IN ('admin', 'member', 'viewer') THEN
    RETURN jsonb_build_object('error', 'invalid_invitation_role');
  END IF;

  -- Keep pending invitations available when their intended user is already a member.
  IF EXISTS (
    SELECT 1
      FROM public.organization_members AS om
     WHERE om.org_id = v_invite.org_id
       AND om.user_id = v_user_id
  ) THEN
    RETURN jsonb_build_object(
      'org_id', v_invite.org_id,
      'already_member', true
    );
  END IF;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_invite.org_id, v_user_id, v_invite.role)
  ON CONFLICT (org_id, user_id) DO NOTHING
  RETURNING user_id INTO v_inserted_user_id;

  -- A concurrent membership creator may win between the check and insert.
  IF v_inserted_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'org_id', v_invite.org_id,
      'already_member', true
    );
  END IF;

  UPDATE public.invitations
     SET accepted_at = now()
   WHERE id = v_invite.id
     AND accepted_at IS NULL;

  RETURN jsonb_build_object(
    'org_id', v_invite.org_id,
    'already_member', false
  );
END;
$p1$;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;

-- Notification rows are server-authored. A user may only transition read_at
-- once from NULL to a timestamp on their own notification.
CREATE OR REPLACE FUNCTION public.guard_notification_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
BEGIN
  IF auth.role() = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - 'read_at') IS DISTINCT FROM (to_jsonb(OLD) - 'read_at') THEN
    RAISE EXCEPTION 'Notification fields are immutable; only read_at may be set'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.read_at IS NOT NULL OR NEW.read_at IS NULL THEN
    RAISE EXCEPTION 'Notification read state may only transition once'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$p1$;

DROP TRIGGER IF EXISTS tr_guard_notification_updates ON public.notifications;
DROP TRIGGER IF EXISTS trg_guard_notification_updates ON public.notifications;
CREATE TRIGGER tr_guard_notification_updates
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_updates();

REVOKE ALL ON FUNCTION public.guard_notification_updates() FROM PUBLIC, anon, authenticated;

-- Remove broad FOR ALL access. The API only needs SELECT and UPDATE(read_at).
DROP POLICY IF EXISTS "notifications: own" ON public.notifications;
DROP POLICY IF EXISTS "notifications: read own" ON public.notifications;
DROP POLICY IF EXISTS "notifications: select own" ON public.notifications;
DROP POLICY IF EXISTS "notifications: mark own read" ON public.notifications;

CREATE POLICY "notifications: select own"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "notifications: mark own read"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

REVOKE INSERT, DELETE ON TABLE public.notifications FROM anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.notifications TO authenticated;

COMMENT ON FUNCTION public.accept_invitation(TEXT) IS
  'Accepts a single-use invitation only for the verified auth.users email; keeps pending invites when the user is already a member.';
COMMENT ON FUNCTION public.guard_notification_updates() IS
  'Prevents authenticated users from forging or deleting server-authored notifications.';
