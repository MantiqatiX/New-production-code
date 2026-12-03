-- P2 hardening: repair invitation acceptance, notification persistence,
-- subscription status compatibility, API-key revocation boundaries, and
-- SECURITY DEFINER search paths. Apply only to the derived starter database.

BEGIN;

-- Keep the helper functions used by RLS safe from search_path shadowing.
CREATE OR REPLACE FUNCTION auth.user_org_ids()
RETURNS SETOF UUID
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = pg_catalog, public, auth
AS $$
  SELECT om.org_id
  FROM public.organization_members AS om
  WHERE om.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION auth.user_org_role(check_org_id UUID)
RETURNS TEXT
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = pg_catalog, public, auth
AS $$
  SELECT om.role
  FROM public.organization_members AS om
  WHERE om.org_id = check_org_id
    AND om.user_id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth.user_org_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION auth.user_org_role(UUID) FROM PUBLIC;
-- RLS invokes these helpers for anonymous requests too; auth.uid() is NULL
-- for anon, so the functions return no membership rows without leaking data.
GRANT EXECUTE ON FUNCTION auth.user_org_ids() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.user_org_role(UUID) TO anon, authenticated;

-- Trigger functions must not resolve attacker-controlled objects via search_path.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$;

-- Atomic invitation acceptance. Token, expiry, email and membership are
-- validated and consumed in one transaction while the invitation row is locked.
CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_email_confirmed BOOLEAN;
  v_invitation public.invitations%ROWTYPE;
  v_inserted_count INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  SELECT lower(u.email), (u.email_confirmed_at IS NOT NULL)
    INTO v_user_email, v_email_confirmed
  FROM auth.users AS u
  WHERE u.id = v_user_id;

  IF v_user_email IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF NOT COALESCE(v_email_confirmed, FALSE) THEN
    RETURN jsonb_build_object('error', 'email_not_verified');
  END IF;

  SELECT i.*
    INTO v_invitation
  FROM public.invitations AS i
  WHERE i.token = invite_token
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

  IF lower(v_invitation.email) <> v_user_email THEN
    RETURN jsonb_build_object('error', 'invitation_email_mismatch');
  END IF;

  IF v_invitation.role NOT IN ('admin', 'member', 'viewer') THEN
    RETURN jsonb_build_object('error', 'invalid_invitation_role');
  END IF;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_invitation.org_id, v_user_id, v_invitation.role)
  ON CONFLICT (org_id, user_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

  UPDATE public.invitations
  SET accepted_at = now()
  WHERE id = v_invitation.id
    AND accepted_at IS NULL;

  RETURN jsonb_build_object(
    'org_id', v_invitation.org_id,
    'already_member', v_inserted_count = 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;

-- The original base migration has no organization column on notifications.
-- Add it before the trigger writes organization-scoped notifications.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_notifications_org_id
  ON public.notifications (org_id)
  WHERE org_id IS NOT NULL;

-- Align the notification trigger with the canonical schema from migration 001:
-- notifications(user_id, type, title, body, data, read_at), extended here by org_id.
CREATE OR REPLACE FUNCTION public.notify_new_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_member_name TEXT;
  v_org_name TEXT;
  v_admin RECORD;
BEGIN
  IF TG_OP <> 'INSERT' OR NEW.role = 'owner' THEN
    RETURN NEW;
  END IF;

  SELECT p.full_name INTO v_new_member_name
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
      COALESCE(v_new_member_name, 'Someone') || ' joined ' || COALESCE(v_org_name, 'your organization') || '.',
      jsonb_build_object('org_id', NEW.org_id, 'member_user_id', NEW.user_id)
    );
  END LOOP;

  RETURN NEW;
END;
$$;

-- Replace the broad invitation-management policy with explicit role-aware
-- policies. An admin may invite members/viewers, but only an owner may invite
-- another admin. The invited_by claim must match the authenticated actor.
DROP POLICY IF EXISTS "invitations: admins manage" ON public.invitations;
DROP POLICY IF EXISTS "invitations: owners and admins read" ON public.invitations;
DROP POLICY IF EXISTS "invitations: owners and admins create" ON public.invitations;
DROP POLICY IF EXISTS "invitations: owners and admins update" ON public.invitations;
DROP POLICY IF EXISTS "invitations: owners and admins delete" ON public.invitations;

CREATE POLICY "invitations: owners and admins read"
  ON public.invitations FOR SELECT
  USING (auth.user_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY "invitations: owners and admins create"
  ON public.invitations FOR INSERT
  WITH CHECK (
    auth.user_org_role(org_id) IN ('owner', 'admin')
    AND role IN ('admin', 'member', 'viewer')
    AND (role <> 'admin' OR auth.user_org_role(org_id) = 'owner')
    AND invited_by = auth.uid()
  );

CREATE POLICY "invitations: owners and admins update"
  ON public.invitations FOR UPDATE
  USING (auth.user_org_role(org_id) IN ('owner', 'admin'))
  WITH CHECK (
    auth.user_org_role(org_id) IN ('owner', 'admin')
    AND role IN ('admin', 'member', 'viewer')
    AND (role <> 'admin' OR auth.user_org_role(org_id) = 'owner')
  );

CREATE POLICY "invitations: owners and admins delete"
  ON public.invitations FOR DELETE
  USING (auth.user_org_role(org_id) IN ('owner', 'admin'));

-- Stripe can legitimately emit these statuses; keep the DB constraint aligned
-- with the webhook's explicit status allow-list.
ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_status_check;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN (
    'trialing', 'active', 'past_due', 'canceled',
    'incomplete', 'incomplete_expired', 'unpaid', 'paused'
  ));

-- RLS row policies alone cannot restrict which columns an UPDATE changes.
-- Enforce the API-key contract in the database: only a one-way revocation
-- timestamp change is permitted; identity, ownership and key material stay fixed.
CREATE OR REPLACE FUNCTION public.prevent_api_key_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF ROW(
    NEW.id, NEW.org_id, NEW.user_id, NEW.name, NEW.key_hash,
    NEW.key_prefix, NEW.last_used_at, NEW.expires_at, NEW.created_at
  ) IS DISTINCT FROM ROW(
    OLD.id, OLD.org_id, OLD.user_id, OLD.name, OLD.key_hash,
    OLD.key_prefix, OLD.last_used_at, OLD.expires_at, OLD.created_at
  ) THEN
    RAISE EXCEPTION 'API key fields are immutable; only revoked_at may change'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'API key revocation cannot be reversed'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_api_keys_immutable_fields ON public.api_keys;
DROP TRIGGER IF EXISTS tr_guard_api_key_updates ON public.api_keys;
CREATE TRIGGER tr_guard_api_key_updates
  BEFORE UPDATE ON public.api_keys
  FOR EACH ROW EXECUTE FUNCTION public.prevent_api_key_mutation();

COMMIT;
