-- Migration 005: security and schema consistency hardening.
-- Derived from the preserved upstream snapshot. Apply only to a fresh or
-- reviewed database after migrations 001-004; never edit the vendor snapshot.

-- Migration 003 referenced org_id and message, while migration 001 defines
-- body/read_at and no org_id. Keep body/read_at as the canonical DB contract.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS org_id UUID
  REFERENCES public.organizations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_notifications_org_id_created_at
  ON public.notifications (org_id, created_at DESC);

-- Stripe can emit statuses that were excluded by the original CHECK constraint.
ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_status_check;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN (
    'trialing', 'active', 'past_due', 'canceled', 'incomplete',
    'incomplete_expired', 'unpaid', 'paused'
  ));

-- Complete the RPC called by the invitation acceptance route. The function
-- serializes acceptance by locking the invitation row and checks the signed-in
-- user's JWT email before adding membership.
CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
DECLARE
  _invite public.invitations%ROWTYPE;
  _email TEXT;
  _already_member BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF invite_token IS NULL OR length(invite_token) <> 64 THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  SELECT *
    INTO _invite
    FROM public.invitations
   WHERE token = invite_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'invalid_invitation');
  END IF;

  IF _invite.accepted_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'invitation_already_used');
  END IF;

  IF _invite.expires_at IS NULL OR _invite.expires_at <= now() THEN
    RETURN jsonb_build_object('error', 'invitation_expired');
  END IF;

  _email := lower(coalesce(auth.jwt() ->> 'email', ''));
  IF _email = '' OR _email <> lower(_invite.email) THEN
    RETURN jsonb_build_object('error', 'invitation_email_mismatch');
  END IF;

  IF _invite.role NOT IN ('owner', 'admin', 'member', 'viewer') THEN
    RETURN jsonb_build_object('error', 'invalid_invitation_role');
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.organization_members
     WHERE org_id = _invite.org_id
       AND user_id = auth.uid()
  ) INTO _already_member;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (_invite.org_id, auth.uid(), _invite.role)
  ON CONFLICT (org_id, user_id) DO NOTHING;

  UPDATE public.invitations
     SET accepted_at = now()
   WHERE id = _invite.id;

  RETURN jsonb_build_object(
    'org_id', _invite.org_id,
    'already_member', _already_member
  );
END;
$p1$;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;

-- Replace the broken notification trigger with the actual schema contract.
CREATE OR REPLACE FUNCTION public.notify_new_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
DECLARE
  _new_member_name TEXT;
  _org_name TEXT;
  _admin RECORD;
BEGIN
  IF TG_OP <> 'INSERT' OR NEW.role = 'owner' THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO _new_member_name
    FROM public.profiles
   WHERE id = NEW.user_id;

  SELECT name INTO _org_name
    FROM public.organizations
   WHERE id = NEW.org_id;

  FOR _admin IN
    SELECT user_id
      FROM public.organization_members
     WHERE org_id = NEW.org_id
       AND role IN ('owner', 'admin')
       AND user_id <> NEW.user_id
  LOOP
    INSERT INTO public.notifications (user_id, org_id, type, title, body, data)
    VALUES (
      _admin.user_id,
      NEW.org_id,
      'new_member',
      'New member joined',
      coalesce(_new_member_name, 'Someone') || ' joined ' || coalesce(_org_name, 'your organization') || '.',
      jsonb_build_object('organization_id', NEW.org_id, 'member_id', NEW.user_id)
    );
  END LOOP;

  RETURN NEW;
END;
$p1$;

DROP TRIGGER IF EXISTS on_member_joined ON public.organization_members;
CREATE TRIGGER on_member_joined
  AFTER INSERT ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_member();

-- RLS alone cannot restrict which columns a row UPDATE may change. Prevent
-- ordinary authenticated callers from modifying key material or ownership.
CREATE OR REPLACE FUNCTION public.guard_api_key_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Revocation is irreversible for browser roles. A service-role server
  -- operation is the only path that may update usage metadata afterward.
  IF OLD.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'API keys may only be revoked once'
      USING ERRCODE = 'P0001';
  END IF;

  IF (to_jsonb(NEW) - 'revoked_at') IS DISTINCT FROM (to_jsonb(OLD) - 'revoked_at') THEN
    RAISE EXCEPTION 'API key records are immutable except for revocation'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.revoked_at IS NULL THEN
    RAISE EXCEPTION 'API keys may only be revoked once'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$p1$;

REVOKE ALL ON FUNCTION public.guard_api_key_updates() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_guard_api_key_updates ON public.api_keys;
CREATE TRIGGER tr_guard_api_key_updates
  BEFORE UPDATE ON public.api_keys
  FOR EACH ROW EXECUTE FUNCTION public.guard_api_key_updates();

-- Webhook delivery claims. RLS is enabled without authenticated policies:
-- only the server-side service-role client can manage this table.
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('processing', 'processed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts > 0),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  last_error TEXT
);

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
