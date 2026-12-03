-- Migration 022: Serialize owner removal against the organization row as well
-- as an advisory transaction lock. Updating the organization row creates an
-- MVCC write conflict for concurrent REPEATABLE READ transactions; under the
-- default READ COMMITTED isolation it also makes the following count observe
-- the preceding committed owner change.
--
-- If the parent organization is already being deleted, its cascading membership
-- deletes must not be blocked by the "retain one owner" invariant.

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
      PERFORM pg_advisory_xact_lock(hashtextextended(OLD.org_id::text, 0));

      -- Force a real row-version write so concurrent transactions using
      -- REPEATABLE READ cannot both validate against the same old owner set.
      UPDATE public.organizations
         SET updated_at = now()
       WHERE id = OLD.org_id;

      -- The organization may be in the process of being deleted.
      IF NOT FOUND THEN
        RETURN NEW;
      END IF;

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
    -- Cascading deletes caused by deleting the parent organization are allowed.
    -- The parent row is no longer updateable in that transaction.
    PERFORM pg_advisory_xact_lock(hashtextextended(OLD.org_id::text, 0));

    UPDATE public.organizations
       SET updated_at = now()
     WHERE id = OLD.org_id;

    IF NOT FOUND THEN
      RETURN OLD;
    END IF;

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

-- Preserve the trigger-only execution boundary established in migration 020.
REVOKE ALL ON FUNCTION public.guard_organization_membership_mutation()
  FROM PUBLIC, anon, authenticated;
