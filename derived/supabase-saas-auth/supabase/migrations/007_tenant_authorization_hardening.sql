-- P1 migration 007: harden tenant role changes and SECURITY DEFINER functions.
-- Apply after migrations 001-006. Derived implementation only; upstream snapshot is untouched.

-- SECURITY DEFINER helpers must not resolve objects from a caller-controlled search_path.
CREATE OR REPLACE FUNCTION private.user_org_ids()
RETURNS SETOF UUID
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = ''
AS $p1$
  SELECT om.org_id
  FROM public.organization_members AS om
  WHERE om.user_id = auth.uid()
$p1$;

CREATE OR REPLACE FUNCTION private.user_org_role(check_org_id UUID)
RETURNS TEXT
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = ''
AS $p1$
  SELECT om.role
  FROM public.organization_members AS om
  WHERE om.org_id = check_org_id
    AND om.user_id = auth.uid()
$p1$;

REVOKE ALL ON FUNCTION private.user_org_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.user_org_role(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.user_org_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.user_org_role(UUID) TO authenticated, service_role;

-- Keep trigger functions search-path safe and non-callable as general-purpose RPCs.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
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
$p1$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_new_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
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
$p1$;

REVOKE ALL ON FUNCTION public.notify_new_member() FROM PUBLIC, anon, authenticated;

-- Direct authenticated writes may not promote members or manufacture owner/admin roles.
CREATE OR REPLACE FUNCTION public.guard_organization_member_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
DECLARE
  v_actor_role TEXT;
  v_org_id UUID;
  v_owner_count BIGINT;
BEGIN
  -- Trusted server-side administration and migration/test setup.
  IF auth.role() = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_org_id := OLD.org_id;
  ELSE
    v_org_id := NEW.org_id;
  END IF;

  v_actor_role := private.user_org_role(v_org_id);
  IF coalesce(v_actor_role, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Insufficient organization role to manage members'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'owner' THEN
      RAISE EXCEPTION 'Owner role cannot be assigned through member insertion'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.role = 'admin' AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can assign the admin role'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.org_id IS DISTINCT FROM OLD.org_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
      RAISE EXCEPTION 'Organization membership identity fields are immutable'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.role = 'owner' AND OLD.role <> 'owner' THEN
      RAISE EXCEPTION 'Owner role cannot be assigned through member update'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.role = 'admin' AND OLD.role <> 'admin' AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can assign the admin role'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.role = 'owner' AND NEW.role <> 'owner' THEN
      IF v_actor_role <> 'owner' THEN
        RAISE EXCEPTION 'Only an owner can change an owner membership'
          USING ERRCODE = '42501';
      END IF;
      -- Serialize owner demotions for this organization. Without a shared
      -- organization-row lock, two concurrent owner demotions could each see
      -- two owners and both commit, leaving the tenant without an owner.
      PERFORM 1
      FROM public.organizations AS o
      WHERE o.id = OLD.org_id
      FOR UPDATE;

      SELECT count(*) INTO v_owner_count
      FROM public.organization_members AS om
      WHERE om.org_id = OLD.org_id AND om.role = 'owner';
      IF v_owner_count <= 1 THEN
        RAISE EXCEPTION 'The last organization owner cannot be demoted'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    IF OLD.role = 'admin' AND NEW.role <> 'admin' AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can change an admin membership'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  ELSE
    IF OLD.role = 'owner' THEN
      IF v_actor_role <> 'owner' THEN
        RAISE EXCEPTION 'Only an owner can remove an owner membership'
          USING ERRCODE = '42501';
      END IF;
      -- Use the same per-organization lock as owner demotions so concurrent
      -- owner removals cannot orphan the organization.
      PERFORM 1
      FROM public.organizations AS o
      WHERE o.id = OLD.org_id
      FOR UPDATE;

      SELECT count(*) INTO v_owner_count
      FROM public.organization_members AS om
      WHERE om.org_id = OLD.org_id AND om.role = 'owner';
      IF v_owner_count <= 1 THEN
        RAISE EXCEPTION 'The last organization owner cannot be removed'
          USING ERRCODE = '23514';
      END IF;
    ELSIF OLD.role = 'admin' AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can remove an admin membership'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;
END;
$p1$;

REVOKE ALL ON FUNCTION public.guard_organization_member_changes() FROM PUBLIC, anon, authenticated;

-- Replace the single guard trigger installed by migration 006. Do not leave
-- two triggers invoking the same guard function for every membership write.
DROP TRIGGER IF EXISTS trg_guard_organization_member_changes ON public.organization_members;
DROP TRIGGER IF EXISTS tr_guard_organization_member_changes ON public.organization_members;
CREATE TRIGGER tr_guard_organization_member_changes
  BEFORE INSERT OR UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_organization_member_changes();

-- Invitations may only grant admin/member/viewer. An admin may invite members/viewers;
-- only an owner may invite another admin. Accepted state is changed by the trusted RPC.
DO $p1$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'invitations_role_allowed'
      AND conrelid = 'public.invitations'::regclass
  ) THEN
    ALTER TABLE public.invitations
      ADD CONSTRAINT invitations_role_allowed
      CHECK (role IN ('admin', 'member', 'viewer')) NOT VALID;
  END IF;
END;
$p1$;

CREATE OR REPLACE FUNCTION public.guard_invitation_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
DECLARE
  v_actor_role TEXT;
  v_org_id UUID;
BEGIN
  IF auth.role() = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_org_id := OLD.org_id;
  ELSE
    v_org_id := NEW.org_id;
  END IF;

  v_actor_role := private.user_org_role(v_org_id);
  IF coalesce(v_actor_role, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Insufficient organization role to manage invitations'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role NOT IN ('admin', 'member', 'viewer') THEN
      RAISE EXCEPTION 'Invalid invitation role'
        USING ERRCODE = '23514';
    END IF;
    IF NEW.role = 'admin' AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only an owner can invite an admin'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Invitation updates must use a trusted server procedure'
      USING ERRCODE = '42501';
  ELSE
    RETURN OLD;
  END IF;
END;
$p1$;

REVOKE ALL ON FUNCTION public.guard_invitation_changes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_invitation_changes ON public.invitations;
CREATE TRIGGER trg_guard_invitation_changes
  BEFORE INSERT OR UPDATE OR DELETE ON public.invitations
  FOR EACH ROW EXECUTE FUNCTION public.guard_invitation_changes();

-- Only active members may revoke their own keys; owners may revoke any key in their org.
DROP POLICY IF EXISTS "Owner or creator can revoke api keys" ON public.api_keys;
CREATE POLICY "Owner or creator can revoke api keys"
  ON public.api_keys FOR UPDATE
  USING (
    org_id IN (SELECT private.user_org_ids())
    AND (
      user_id = auth.uid()
      OR private.user_org_role(org_id) = 'owner'
    )
  )
  WITH CHECK (
    org_id IN (SELECT private.user_org_ids())
    AND (
      user_id = auth.uid()
      OR private.user_org_role(org_id) = 'owner'
    )
  );

-- Audit writes are server-side only. Do not expose the SECURITY DEFINER helper as an RPC.
CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_org_id UUID,
  p_user_id UUID,
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.audit_logs (
    org_id, user_id, action, resource_type, resource_id, metadata
  )
  VALUES (
    p_org_id, p_user_id, p_action, p_resource_type, p_resource_id, p_metadata
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$p1$;

REVOKE ALL ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_audit_event(UUID, UUID, TEXT, TEXT, TEXT, JSONB)
  TO service_role;

COMMENT ON FUNCTION public.guard_organization_member_changes() IS
  'Prevents privilege escalation through direct organization_members writes.';
COMMENT ON FUNCTION public.guard_invitation_changes() IS
  'Enforces invitation role boundaries for authenticated writers.';
