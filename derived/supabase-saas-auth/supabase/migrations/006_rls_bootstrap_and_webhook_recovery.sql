-- Migration 006: atomic workspace bootstrap, role guards, and webhook recovery.
-- This belongs to the derived working copy only. The upstream snapshot remains unchanged.

-- The original membership FK points to auth.users, which is not exposed for
-- relational selects. Add a public profile FK for the team view.
DO $p1$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'organization_members_profile_id_fkey'
       AND conrelid = 'public.organization_members'::regclass
  ) THEN
    ALTER TABLE public.organization_members
      ADD CONSTRAINT organization_members_profile_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END;
$p1$;

-- Lock the search path for SECURITY DEFINER helpers and auth trigger.
ALTER FUNCTION private.user_org_ids() SET search_path = '';
ALTER FUNCTION private.user_org_role(UUID) SET search_path = '';
ALTER FUNCTION public.handle_new_user() SET search_path = '';

-- Match the application permission check: owners and admins may edit general
-- organization details.
DROP POLICY IF EXISTS "organizations: owners update" ON public.organizations;
CREATE POLICY "organizations: owners and admins update"
  ON public.organizations FOR UPDATE
  USING (private.user_org_role(id) IN ('owner', 'admin'))
  WITH CHECK (private.user_org_role(id) IN ('owner', 'admin'));

-- Replace broad FOR ALL membership permissions with narrowly scoped access.
DROP POLICY IF EXISTS "org_members: see same org" ON public.organization_members;
DROP POLICY IF EXISTS "org_members: owners manage" ON public.organization_members;

CREATE POLICY "org_members: same org read"
  ON public.organization_members FOR SELECT
  USING (org_id IN (SELECT private.user_org_ids()));

CREATE POLICY "org_members: owner or admin insert"
  ON public.organization_members FOR INSERT
  WITH CHECK (
    private.user_org_role(org_id) = 'owner'
    OR (
      private.user_org_role(org_id) = 'admin'
      AND role IN ('member', 'viewer')
    )
  );

CREATE POLICY "org_members: owner or admin update"
  ON public.organization_members FOR UPDATE
  USING (
    private.user_org_role(org_id) = 'owner'
    OR (
      private.user_org_role(org_id) = 'admin'
      AND role IN ('member', 'viewer')
    )
  )
  WITH CHECK (
    private.user_org_role(org_id) = 'owner'
    OR (
      private.user_org_role(org_id) = 'admin'
      AND role IN ('member', 'viewer')
    )
  );

CREATE POLICY "org_members: owner or admin delete"
  ON public.organization_members FOR DELETE
  USING (
    private.user_org_role(org_id) = 'owner'
    OR (
      private.user_org_role(org_id) = 'admin'
      AND role IN ('member', 'viewer')
    )
  );

CREATE OR REPLACE FUNCTION public.guard_organization_member_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
DECLARE
  _org_id UUID;
  _actor_role TEXT;
  _owner_count INTEGER;
BEGIN
  IF auth.role() = 'service_role' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    _org_id := OLD.org_id;
  ELSE
    _org_id := NEW.org_id;
  END IF;

  _actor_role := private.user_org_role(_org_id);

  -- Workspace bootstrap: the only member is the owner inserted in the same
  -- transaction as the organization by create_organization_with_owner().
  IF TG_OP = 'INSERT'
     AND _actor_role IS NULL
     AND NEW.role = 'owner'
     AND NOT EXISTS (
       SELECT 1 FROM public.organization_members WHERE org_id = NEW.org_id
     )
     AND EXISTS (
       SELECT 1 FROM public.organizations WHERE id = NEW.org_id
     ) THEN
    RETURN NEW;
  END IF;

  -- Invitation bootstrap: accept_invitation() verifies the token, email,
  -- expiration, and row lock before inserting the matching membership.
  IF TG_OP = 'INSERT'
     AND _actor_role IS NULL
     AND EXISTS (
       SELECT 1
         FROM public.invitations i
        WHERE i.org_id = NEW.org_id
          AND lower(i.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
          AND i.accepted_at IS NULL
          AND i.expires_at > now()
          AND i.role = NEW.role
     ) THEN
    RETURN NEW;
  END IF;

  IF coalesce(_actor_role, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Insufficient organization membership privileges'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'owner' AND _actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can appoint another owner'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.org_id <> OLD.org_id OR NEW.user_id <> OLD.user_id THEN
      RAISE EXCEPTION 'Organization and user identity cannot be changed'
        USING ERRCODE = '42501';
    END IF;

    IF _actor_role = 'admin'
       AND (OLD.role NOT IN ('member', 'viewer') OR NEW.role NOT IN ('member', 'viewer')) THEN
      RAISE EXCEPTION 'Admins may only manage member and viewer roles'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.role = 'owner' AND NEW.role <> 'owner' THEN
      SELECT count(*) INTO _owner_count
        FROM public.organization_members
       WHERE org_id = OLD.org_id AND role = 'owner';
      IF _owner_count <= 1 THEN
        RAISE EXCEPTION 'An organization must retain at least one owner'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    IF NEW.role = 'owner' AND _actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can appoint another owner'
        USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF _actor_role = 'admin' AND OLD.role NOT IN ('member', 'viewer') THEN
      RAISE EXCEPTION 'Admins may only remove members and viewers'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.role = 'owner' THEN
      SELECT count(*) INTO _owner_count
        FROM public.organization_members
       WHERE org_id = OLD.org_id AND role = 'owner';
      IF _owner_count <= 1 THEN
        RAISE EXCEPTION 'The last organization owner cannot be removed'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$p1$;

DROP TRIGGER IF EXISTS tr_guard_organization_member_changes
  ON public.organization_members;
CREATE TRIGGER tr_guard_organization_member_changes
  BEFORE INSERT OR UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_organization_member_changes();

-- Create the organization and initial owner atomically. Direct INSERT into
-- organizations remains unavailable to authenticated users through RLS.
CREATE OR REPLACE FUNCTION public.create_organization_with_owner(org_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
DECLARE
  _org_id UUID;
  _base_slug TEXT;
  _display_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  _display_name := btrim(coalesce(org_name, ''));
  IF length(_display_name) < 2 OR length(_display_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.organization_members WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'User already belongs to an organization'
      USING ERRCODE = '23505';
  END IF;

  _base_slug := lower(regexp_replace(_display_name, '[^a-zA-Z0-9]+', '-', 'g'));
  _base_slug := trim(both '-' from _base_slug);
  IF _base_slug = '' THEN _base_slug := 'workspace'; END IF;
  _base_slug := left(_base_slug, 36) || '-' ||
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  INSERT INTO public.organizations (name, slug)
  VALUES (_display_name, _base_slug)
  RETURNING id INTO _org_id;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (_org_id, auth.uid(), 'owner');

  RETURN _org_id;
END;
$p1$;

REVOKE ALL ON FUNCTION public.create_organization_with_owner(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization_with_owner(TEXT) TO authenticated;

-- End users may read and mark their own notifications as read, but cannot
-- forge notification content or delete notification history.
DROP POLICY IF EXISTS "notifications: own" ON public.notifications;
CREATE POLICY "notifications: read own"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "notifications: mark own read"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Notification creation and deletion are server-owned operations. RLS remains
-- an additional row-level boundary; table privileges reject these writes early.
REVOKE INSERT, DELETE ON public.notifications FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_notification_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - 'read_at') IS DISTINCT FROM (to_jsonb(OLD) - 'read_at') THEN
    RAISE EXCEPTION 'Notification content is immutable for end users'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.read_at IS NULL THEN
    RAISE EXCEPTION 'Notifications may only be marked as read'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$p1$;

REVOKE ALL ON FUNCTION public.guard_notification_updates() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_guard_notification_updates ON public.notifications;
CREATE TRIGGER tr_guard_notification_updates
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_updates();

-- Restrict the SECURITY DEFINER audit function to trusted server-side calls.
REVOKE ALL ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB)
  TO service_role;

-- Reclaim webhook events abandoned in "processing" after a five-minute lease.
ALTER TABLE public.stripe_webhook_events
  ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMPTZ;

UPDATE public.stripe_webhook_events
   SET processing_started_at = coalesce(received_at, now())
 WHERE status = 'processing'
   AND processing_started_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_processing_lease
  ON public.stripe_webhook_events (processing_started_at)
  WHERE status = 'processing';
