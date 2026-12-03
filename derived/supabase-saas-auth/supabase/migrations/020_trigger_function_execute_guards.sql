-- Migration 020: Keep trigger-only functions unavailable as callable RPCs.
-- PostgreSQL executes an installed trigger without requiring the invoking
-- application role to have direct EXECUTE permission on the trigger function.
-- These functions are implementation details, not public database APIs.

REVOKE ALL ON FUNCTION public.set_updated_at()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.notify_new_member()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.sync_notification_compat_fields()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.prevent_api_key_mutation_except_revocation()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.guard_organization_membership_mutation()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.complete_profile_on_organization_membership()
  FROM PUBLIC, anon, authenticated;
