-- Migration 010: Restrict organization membership administration.
-- Admins can manage non-owner members but cannot promote anyone to owner,
-- mutate membership identity/tenant keys, or remove the last organization owner.

DROP POLICY IF EXISTS "org_members: owners manage" ON public.organization_members;

CREATE POLICY "org_members: owners and admins add members"
  ON public.organization_members
  FOR INSERT
  WITH CHECK (
    app_private.user_org_role(org_id) IN ('owner', 'admin')
    AND (role <> 'owner' OR app_private.user_org_role(org_id) = 'owner')
  );

CREATE POLICY "org_members: owners and admins update member roles"
  ON public.organization_members
  FOR UPDATE
  USING (
    app_private.user_org_role(org_id) = 'owner'
    OR (
      app_private.user_org_role(org_id) = 'admin'
      AND role <> 'owner'
    )
  )
  WITH CHECK (
    role <> 'owner'
    OR app_private.user_org_role(org_id) = 'owner'
  );

CREATE POLICY "org_members: owners and admins remove non-owner members"
  ON public.organization_members
  FOR DELETE
  USING (
    app_private.user_org_role(org_id) = 'owner'
    OR (
      app_private.user_org_role(org_id) = 'admin'
      AND role <> 'owner'
    )
  );

CREATE OR REPLACE FUNCTION public.guard_organization_membership_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_remaining_owners INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.org_id IS DISTINCT FROM OLD.org_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
      RAISE EXCEPTION 'Membership identity and organization cannot be changed'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.role = 'owner' AND NEW.role <> 'owner' THEN
      -- Serialize owner demotions/deletions for this organization.
      PERFORM pg_advisory_xact_lock(hashtextextended(OLD.org_id::text, 0));

      SELECT count(*)
        INTO v_remaining_owners
        FROM public.organization_members
       WHERE org_id = OLD.org_id
         AND role = 'owner'
         AND user_id <> OLD.user_id;

      IF v_remaining_owners = 0 THEN
        RAISE EXCEPTION 'An organization must retain at least one owner'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' AND OLD.role = 'owner' THEN
    -- Serialize owner demotions/deletions for this organization.
    PERFORM pg_advisory_xact_lock(hashtextextended(OLD.org_id::text, 0));

    SELECT count(*)
      INTO v_remaining_owners
      FROM public.organization_members
     WHERE org_id = OLD.org_id
       AND role = 'owner'
       AND user_id <> OLD.user_id;

    IF v_remaining_owners = 0 THEN
      RAISE EXCEPTION 'An organization must retain at least one owner'
        USING ERRCODE = '23514';
    END IF;

    RETURN OLD;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_organization_membership_mutation
  ON public.organization_members;

CREATE TRIGGER tr_guard_organization_membership_mutation
  BEFORE UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_organization_membership_mutation();
