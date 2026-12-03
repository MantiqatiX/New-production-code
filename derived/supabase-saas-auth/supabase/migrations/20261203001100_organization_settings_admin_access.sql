-- Migration 011: Match organization settings permissions to the server action.
-- The UI and server action permit owners and admins to rename the organization.

DROP POLICY IF EXISTS "organizations: owners update" ON public.organizations;
DROP POLICY IF EXISTS "organizations: owners and admins update" ON public.organizations;

CREATE POLICY "organizations: owners and admins update"
  ON public.organizations
  FOR UPDATE
  USING (app_private.user_org_role(id) IN ('owner', 'admin'))
  WITH CHECK (app_private.user_org_role(id) IN ('owner', 'admin'));
