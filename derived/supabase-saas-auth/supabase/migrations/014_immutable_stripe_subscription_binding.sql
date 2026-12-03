-- Migration 014: make Stripe subscription tenant/customer binding immutable.
-- Application-side read/validate/upsert alone is not atomic: two concurrent
-- webhook deliveries can both read an absent row before one insert wins.
-- This trigger enforces tenant binding at the database write boundary.

CREATE OR REPLACE FUNCTION public.guard_subscription_tenant_binding()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.stripe_subscription_id IS NOT NULL
     AND (
       NEW.org_id IS DISTINCT FROM OLD.org_id
       OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
       OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
     ) THEN
    RAISE EXCEPTION 'Stripe subscription tenant and customer bindings are immutable'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$p1$;

REVOKE ALL ON FUNCTION public.guard_subscription_tenant_binding()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS tr_guard_subscription_tenant_binding
  ON public.subscriptions;
CREATE TRIGGER tr_guard_subscription_tenant_binding
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.guard_subscription_tenant_binding();

COMMENT ON FUNCTION public.guard_subscription_tenant_binding() IS
  'Prevents updates and concurrent webhook upserts from moving an existing Stripe subscription between organizations or customers.';
