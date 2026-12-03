-- Migration 013: Prevent tenant admins from editing billing-controlled organization fields.
-- The application settings form only permits changing the organization name.
-- Subscription plan changes must be performed by the trusted billing webhook.

REVOKE UPDATE ON TABLE public.organizations FROM PUBLIC, anon, authenticated;

-- Keep row-level authorization from migration 011 and narrow column-level
-- privileges so authenticated clients can update only the organization name.
GRANT UPDATE (name) ON TABLE public.organizations TO authenticated;

COMMENT ON COLUMN public.organizations.plan IS
  'Billing-controlled plan. Do not allow authenticated clients to update this column directly.';
