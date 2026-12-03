-- Migration 009: Create an organization and its first owner atomically.
-- Direct browser inserts are intentionally not granted by the RLS policies.
-- This narrowly scoped SECURITY DEFINER RPC is the authenticated onboarding path.

CREATE OR REPLACE FUNCTION public.create_organization(
  p_name TEXT,
  p_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_name TEXT := btrim(COALESCE(p_name, ''));
  v_slug TEXT := lower(btrim(COALESCE(p_slug, '')));
  v_email TEXT;
  v_full_name TEXT;
  v_avatar_url TEXT;
  v_org_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  IF length(v_name) < 1 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'Workspace name must contain 1 to 120 characters'
      USING ERRCODE = '22023';
  END IF;

  IF length(v_slug) < 3 OR length(v_slug) > 80
     OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Workspace slug is invalid'
      USING ERRCODE = '22023';
  END IF;

  SELECT email, raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'avatar_url'
    INTO v_email, v_full_name, v_avatar_url
    FROM auth.users
   WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authenticated user record was not found'
      USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (v_user_id, v_email, v_full_name, v_avatar_url)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organizations (name, slug)
  VALUES (v_name, v_slug)
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_org_id, v_user_id, 'owner');

  RETURN v_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_organization(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization(TEXT, TEXT) TO authenticated;
