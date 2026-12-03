-- Migration 008: Make organization member profiles joinable and readable within a tenant.
-- The application queries profiles through organization_members. The original
-- foreign key targeted auth.users, which is not an exposed PostgREST relation.

-- Backfill profile rows for any pre-existing Auth users before changing the FK.
INSERT INTO public.profiles (id, email, full_name, avatar_url)
SELECT
  u.id,
  u.email,
  u.raw_user_meta_data ->> 'full_name',
  u.raw_user_meta_data ->> 'avatar_url'
FROM auth.users AS u
ON CONFLICT (id) DO NOTHING;

-- Keep the conventional FK name so PostgREST can resolve profiles(...) joins.
ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_user_id_fkey;

ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES public.profiles (id)
  ON DELETE CASCADE
  NOT VALID;

ALTER TABLE public.organization_members
  VALIDATE CONSTRAINT organization_members_user_id_fkey;

-- Allow authenticated members to read profiles of people sharing at least one
-- organization with them. The existing "profiles: own" policy remains in place
-- for self-service profile management.
DROP POLICY IF EXISTS "profiles: same organization members read" ON public.profiles;

CREATE POLICY "profiles: same organization members read"
  ON public.profiles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_members AS target_member
      JOIN public.organization_members AS current_member
        ON current_member.org_id = target_member.org_id
      WHERE target_member.user_id = public.profiles.id
        AND current_member.user_id = auth.uid()
    )
  );
