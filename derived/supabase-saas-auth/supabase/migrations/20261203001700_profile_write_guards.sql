-- Migration 017: Keep profile identity and onboarding fields server-controlled.
-- Authenticated users may edit only their own display name and avatar URL via RLS.

REVOKE INSERT, UPDATE, DELETE ON TABLE public.profiles
  FROM PUBLIC, anon, authenticated;

GRANT UPDATE (full_name, avatar_url)
  ON TABLE public.profiles TO authenticated;

COMMENT ON COLUMN public.profiles.onboarding_completed IS
  'Server-controlled onboarding state. Authenticated clients cannot update this column directly.';
