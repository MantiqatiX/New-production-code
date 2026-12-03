-- Migration 024: Move tenant RLS helpers to a private application schema.
-- Supabase manages the auth schema and does not permit application migrations
-- to create helper functions there. The private schema is not exposed through
-- the Data API; only the roles evaluating RLS policies can execute these
-- narrow SECURITY DEFINER helpers.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE CREATE ON SCHEMA private FROM anon, authenticated;
GRANT USAGE ON SCHEMA private TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.user_org_ids()
RETURNS SETOF UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT org_id
  FROM public.organization_members
  WHERE user_id = (SELECT auth.uid())
$$;

CREATE OR REPLACE FUNCTION private.user_org_role(check_org_id UUID)
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role
  FROM public.organization_members
  WHERE org_id = check_org_id
    AND user_id = (SELECT auth.uid())
$$;

REVOKE ALL ON FUNCTION private.user_org_ids() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.user_org_role(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.user_org_ids() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.user_org_role(UUID) TO anon, authenticated;

-- Organizations
DROP POLICY IF EXISTS "organizations: members read" ON public.organizations;
CREATE POLICY "organizations: members read" ON public.organizations
  FOR SELECT
  USING (id IN (SELECT private.user_org_ids()));

DROP POLICY IF EXISTS "organizations: owners update" ON public.organizations;
DROP POLICY IF EXISTS "organizations: owners and admins update" ON public.organizations;
CREATE POLICY "organizations: owners and admins update" ON public.organizations
  FOR UPDATE
  USING (private.user_org_role(id) IN ('owner', 'admin'))
  WITH CHECK (private.user_org_role(id) IN ('owner', 'admin'));

-- Organization memberships
DROP POLICY IF EXISTS "org_members: see same org" ON public.organization_members;
CREATE POLICY "org_members: see same org" ON public.organization_members
  FOR SELECT
  USING (org_id IN (SELECT private.user_org_ids()));

DROP POLICY IF EXISTS "org_members: owners manage" ON public.organization_members;
DROP POLICY IF EXISTS "org_members: owners and admins add members" ON public.organization_members;
CREATE POLICY "org_members: owners and admins add members" ON public.organization_members
  FOR INSERT
  WITH CHECK (
    private.user_org_role(org_id) IN ('owner', 'admin')
    AND (role <> 'owner' OR private.user_org_role(org_id) = 'owner')
  );

DROP POLICY IF EXISTS "org_members: owners and admins update member roles" ON public.organization_members;
CREATE POLICY "org_members: owners and admins update member roles" ON public.organization_members
  FOR UPDATE
  USING (
    private.user_org_role(org_id) = 'owner'
    OR (
      private.user_org_role(org_id) = 'admin'
      AND role <> 'owner'
    )
  )
  WITH CHECK (
    role <> 'owner'
    OR private.user_org_role(org_id) = 'owner'
  );

DROP POLICY IF EXISTS "org_members: owners and admins remove non-owner members" ON public.organization_members;
CREATE POLICY "org_members: owners and admins remove non-owner members" ON public.organization_members
  FOR DELETE
  USING (
    private.user_org_role(org_id) = 'owner'
    OR (
      private.user_org_role(org_id) = 'admin'
      AND role <> 'owner'
    )
  );

-- Audit logs
DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Admins can view audit logs" ON public.audit_logs
  FOR SELECT
  USING (
    org_id IS NOT NULL
    AND private.user_org_role(org_id) IN ('owner', 'admin')
  );

-- Invitations
DROP POLICY IF EXISTS "invitations: admins manage" ON public.invitations;
CREATE POLICY "invitations: admins manage" ON public.invitations
  FOR ALL
  USING (private.user_org_role(org_id) IN ('owner', 'admin'));

-- Subscriptions
DROP POLICY IF EXISTS "subscriptions: org members read" ON public.subscriptions;
CREATE POLICY "subscriptions: org members read" ON public.subscriptions
  FOR SELECT
  USING (org_id IN (SELECT private.user_org_ids()));

-- API keys
DROP POLICY IF EXISTS "Members view org api keys" ON public.api_keys;
CREATE POLICY "Members view org api keys" ON public.api_keys
  FOR SELECT
  USING (org_id IN (SELECT private.user_org_ids()));

DROP POLICY IF EXISTS "Owners and admins create api keys" ON public.api_keys;
CREATE POLICY "Owners and admins create api keys" ON public.api_keys
  FOR INSERT
  WITH CHECK (
    private.user_org_role(org_id) IN ('owner', 'admin')
    AND user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Owner or creator can revoke api keys" ON public.api_keys;
CREATE POLICY "Owner or creator can revoke api keys" ON public.api_keys
  FOR UPDATE
  USING (
    user_id = auth.uid()
    OR private.user_org_role(org_id) = 'owner'
  )
  WITH CHECK (
    user_id = auth.uid()
    OR private.user_org_role(org_id) = 'owner'
  );

-- Webhooks
DROP POLICY IF EXISTS "Admins manage webhooks" ON public.webhooks;
CREATE POLICY "Admins manage webhooks" ON public.webhooks
  FOR ALL
  USING (private.user_org_role(org_id) IN ('owner', 'admin'))
  WITH CHECK (private.user_org_role(org_id) IN ('owner', 'admin'));

COMMENT ON SCHEMA private IS
  'Internal application helpers; keep this schema out of Supabase Data API exposed schemas.';
COMMENT ON FUNCTION private.user_org_ids() IS
  'Returns organization IDs for the authenticated request; internal RLS helper.';
COMMENT ON FUNCTION private.user_org_role(UUID) IS
  'Returns the current request user role in one organization; internal RLS helper.';
