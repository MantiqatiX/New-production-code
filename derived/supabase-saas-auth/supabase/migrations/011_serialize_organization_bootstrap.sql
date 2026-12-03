-- P1 migration 011: serialize concurrent initial-organization creation per user.
-- The prior membership pre-check could race when a user submitted two create
-- requests at the same time. Locking the canonical auth.users row makes the
-- membership check and workspace bootstrap mutually exclusive for that user.

CREATE OR REPLACE FUNCTION public.create_organization_with_owner(org_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $p1$
DECLARE
  v_org_id UUID;
  v_base_slug TEXT;
  v_display_name TEXT;
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  v_display_name := btrim(coalesce(org_name, ''));
  IF length(v_display_name) < 2 OR length(v_display_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize all workspace-bootstrap attempts by this authenticated user.
  PERFORM 1
    FROM auth.users AS u
   WHERE u.id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authenticated user record was not found'
      USING ERRCODE = '28000';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.organization_members AS om
     WHERE om.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'User already belongs to an organization'
      USING ERRCODE = '23505';
  END IF;

  v_base_slug := lower(regexp_replace(v_display_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_base_slug := trim(both '-' from v_base_slug);
  IF v_base_slug = '' THEN v_base_slug := 'workspace'; END IF;
  v_base_slug := left(v_base_slug, 36) || '-' ||
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  INSERT INTO public.organizations (name, slug)
  VALUES (v_display_name, v_base_slug)
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_org_id, v_user_id, 'owner');

  RETURN v_org_id;
END;
$p1$;

REVOKE ALL ON FUNCTION public.create_organization_with_owner(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization_with_owner(TEXT) TO authenticated;

COMMENT ON FUNCTION public.create_organization_with_owner(TEXT) IS
  'Creates a first organization atomically and serializes concurrent creation attempts by locking the authenticated auth.users row.';
