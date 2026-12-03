-- P1 migration 005: invitation acceptance, notification contract, API-key revocation.
-- Apply after migrations 001-004. This is a derived implementation only.

-- Notifications use one canonical application/database contract:
-- body + read_at, with org_id available for organization-scoped events.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_notifications_org_created
  ON public.notifications (org_id, created_at DESC)
  WHERE org_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.notify_new_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_member_name TEXT;
  v_org_name TEXT;
  v_admin RECORD;
BEGIN
  IF TG_OP <> 'INSERT' OR NEW.role = 'owner' THEN
    RETURN NEW;
  END IF;

  SELECT p.full_name INTO v_member_name
  FROM public.profiles AS p
  WHERE p.id = NEW.user_id;

  SELECT o.name INTO v_org_name
  FROM public.organizations AS o
  WHERE o.id = NEW.org_id;

  FOR v_admin IN
    SELECT om.user_id
    FROM public.organization_members AS om
    WHERE om.org_id = NEW.org_id
      AND om.role IN ('owner', 'admin')
      AND om.user_id <> NEW.user_id
  LOOP
    INSERT INTO public.notifications (user_id, org_id, type, title, body, data)
    VALUES (
      v_admin.user_id,
      NEW.org_id,
      'new_member',
      'New member joined',
      COALESCE(v_member_name, 'Someone') || ' joined ' || COALESCE(v_org_name, 'your organization') || '.',
      jsonb_build_object('member_user_id', NEW.user_id)
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_member_joined ON public.organization_members;
CREATE TRIGGER on_member_joined
  AFTER INSERT ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_member();

-- Atomically consume an invitation for the authenticated user.
CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_invitation public.invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  SELECT lower(u.email) INTO v_user_email
  FROM auth.users AS u
  WHERE u.id = v_user_id;

  IF v_user_email IS NULL THEN
    RETURN jsonb_build_object('error', 'user_email_unavailable');
  END IF;

  SELECT i.* INTO v_invitation
  FROM public.invitations AS i
  WHERE i.token = invite_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'invitation_not_found');
  END IF;

  IF lower(v_invitation.email) <> v_user_email THEN
    RETURN jsonb_build_object('error', 'email_mismatch');
  END IF;

  IF v_invitation.expires_at IS NOT NULL AND v_invitation.expires_at <= now() THEN
    RETURN jsonb_build_object('error', 'invitation_expired');
  END IF;

  IF v_invitation.role NOT IN ('admin', 'member', 'viewer') THEN
    RETURN jsonb_build_object('error', 'invalid_invitation_role');
  END IF;

  IF v_invitation.accepted_at IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.organization_members AS om
      WHERE om.org_id = v_invitation.org_id AND om.user_id = v_user_id
    ) THEN
      RETURN jsonb_build_object(
        'org_id', v_invitation.org_id,
        'already_member', true
      );
    END IF;
    RETURN jsonb_build_object('error', 'invitation_already_used');
  END IF;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_invitation.org_id, v_user_id, v_invitation.role)
  ON CONFLICT (org_id, user_id) DO NOTHING;

  UPDATE public.invitations
  SET accepted_at = now()
  WHERE id = v_invitation.id;

  RETURN jsonb_build_object(
    'org_id', v_invitation.org_id,
    'already_member', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;

-- RLS policies decide who may attempt revocation; this trigger guarantees that
-- the only mutable column is revoked_at, and only a one-way NULL -> timestamp transition.
CREATE OR REPLACE FUNCTION public.enforce_api_key_revocation_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Trusted server-side webhook/usage handlers may maintain operational metadata.
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.org_id IS DISTINCT FROM OLD.org_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.name IS DISTINCT FROM OLD.name
    OR NEW.key_hash IS DISTINCT FROM OLD.key_hash
    OR NEW.key_prefix IS DISTINCT FROM OLD.key_prefix
    OR NEW.last_used_at IS DISTINCT FROM OLD.last_used_at
    OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'API key fields are immutable';
  END IF;

  IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL THEN
    RAISE EXCEPTION 'API keys may only be revoked once';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_api_keys_revoke_only ON public.api_keys;
CREATE TRIGGER trg_api_keys_revoke_only
  BEFORE UPDATE ON public.api_keys
  FOR EACH ROW EXECUTE FUNCTION public.enforce_api_key_revocation_only();

COMMENT ON FUNCTION public.accept_invitation(TEXT) IS
  'Atomically accepts a single-use organization invitation for the authenticated matching email.';
COMMENT ON FUNCTION public.enforce_api_key_revocation_only() IS
  'Prevents API-key mutation except a one-way revoked_at transition.';
