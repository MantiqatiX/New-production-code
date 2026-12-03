-- Migration 019: Complete onboarding when a user receives an organization membership.
-- This keeps onboarding state server-controlled after profile write privileges
-- are narrowed in migration 017.

CREATE OR REPLACE FUNCTION public.complete_profile_on_organization_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.profiles
     SET onboarding_completed = TRUE
   WHERE id = NEW.user_id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_profile_on_organization_membership() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_complete_profile_on_organization_membership
  ON public.organization_members;

CREATE TRIGGER tr_complete_profile_on_organization_membership
  AFTER INSERT ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.complete_profile_on_organization_membership();
