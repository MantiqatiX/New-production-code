-- Migration 027: Durable, organization-scoped Stripe Checkout idempotency.
-- All mutations are performed through service_role-only RPCs. Browser roles
-- cannot inspect session URLs, idempotency keys, or lease state.

CREATE TABLE IF NOT EXISTS public.checkout_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('starter', 'pro')),
  price_id TEXT NOT NULL CHECK (length(price_id) BETWEEN 1 AND 255),
  stripe_customer_id TEXT,
  success_url TEXT NOT NULL,
  cancel_url TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('creating', 'ready', 'failed', 'expired')),
  lease_token UUID,
  lease_expires_at TIMESTAMPTZ,
  stripe_session_id TEXT UNIQUE,
  checkout_url TEXT,
  session_expires_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (status = 'creating' AND lease_token IS NOT NULL AND lease_expires_at IS NOT NULL)
    OR status <> 'creating'
  ),
  CHECK (
    status <> 'ready'
    OR (
      stripe_session_id IS NOT NULL
      AND checkout_url IS NOT NULL
      AND session_expires_at IS NOT NULL
    )
  )
);

ALTER TABLE public.checkout_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.checkout_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.checkout_attempts TO service_role;

CREATE UNIQUE INDEX IF NOT EXISTS idx_checkout_attempts_one_active_per_org
  ON public.checkout_attempts (org_id)
  WHERE status IN ('creating', 'ready');

CREATE INDEX IF NOT EXISTS idx_checkout_attempts_org_created
  ON public.checkout_attempts (org_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.claim_checkout_attempt(
  p_org_id UUID,
  p_plan TEXT,
  p_price_id TEXT,
  p_stripe_customer_id TEXT,
  p_success_url TEXT,
  p_cancel_url TEXT,
  p_lease_token UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $claim$
DECLARE
  v_attempt public.checkout_attempts%ROWTYPE;
  v_attempt_id UUID;
  v_idempotency_key TEXT;
BEGIN
  IF p_org_id IS NULL
     OR p_plan IS NULL OR p_plan NOT IN ('starter', 'pro')
     OR p_price_id IS NULL OR length(p_price_id) < 1 OR length(p_price_id) > 255
     OR p_success_url IS NULL OR length(p_success_url) < 1 OR length(p_success_url) > 2048
     OR p_cancel_url IS NULL OR length(p_cancel_url) < 1 OR length(p_cancel_url) > 2048
     OR p_lease_token IS NULL THEN
    RAISE EXCEPTION 'Invalid checkout attempt parameters'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize all checkout creation for an organization. The row lock is held
  -- only during this short database function, never during the Stripe request.
  PERFORM 1
    FROM public.organizations
   WHERE id = p_org_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization does not exist'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_attempt
    FROM public.checkout_attempts
   WHERE org_id = p_org_id
     AND status IN ('creating', 'ready')
   ORDER BY created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF FOUND THEN
    IF v_attempt.plan <> p_plan OR v_attempt.price_id <> p_price_id THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;

    IF v_attempt.status = 'ready' THEN
      IF v_attempt.session_expires_at > now() THEN
        RETURN jsonb_build_object(
          'status', 'ready',
          'checkout_url', v_attempt.checkout_url,
          'session_expires_at', v_attempt.session_expires_at
        );
      END IF;

      UPDATE public.checkout_attempts
         SET status = 'expired',
             updated_at = now()
       WHERE id = v_attempt.id;
    ELSE
      IF v_attempt.lease_expires_at > now() THEN
        RETURN jsonb_build_object('status', 'in_progress');
      END IF;

      -- Preserve the original Stripe idempotency key when reclaiming an
      -- abandoned attempt. If Stripe created the Session before the caller
      -- lost its response, Stripe returns that same Session on the retry.
      UPDATE public.checkout_attempts
         SET lease_token = p_lease_token,
             lease_expires_at = now() + interval '3 minutes',
             updated_at = now()
       WHERE id = v_attempt.id
       RETURNING id, idempotency_key
            INTO v_attempt_id, v_idempotency_key;

      RETURN jsonb_build_object(
        'status', 'claimed',
        'attempt_id', v_attempt_id,
        'idempotency_key', v_idempotency_key,
        'lease_token', p_lease_token,
        'stripe_customer_id', v_attempt.stripe_customer_id,
        'success_url', v_attempt.success_url,
        'cancel_url', v_attempt.cancel_url
      );
    END IF;
  END IF;

  INSERT INTO public.checkout_attempts (
    org_id, plan, price_id, stripe_customer_id, success_url, cancel_url,
    idempotency_key, status, lease_token, lease_expires_at
  )
  VALUES (
    p_org_id, p_plan, p_price_id, p_stripe_customer_id, p_success_url, p_cancel_url,
    'saas_checkout_' || gen_random_uuid()::text,
    'creating', p_lease_token, now() + interval '3 minutes'
  )
  RETURNING id, idempotency_key
       INTO v_attempt_id, v_idempotency_key;

  RETURN jsonb_build_object(
    'status', 'claimed',
    'attempt_id', v_attempt_id,
    'idempotency_key', v_idempotency_key,
    'lease_token', p_lease_token,
    'stripe_customer_id', p_stripe_customer_id,
    'success_url', p_success_url,
    'cancel_url', p_cancel_url
  );
END;
$claim$;

CREATE OR REPLACE FUNCTION public.complete_checkout_attempt(
  p_attempt_id UUID,
  p_lease_token UUID,
  p_session_id TEXT,
  p_checkout_url TEXT,
  p_session_expires_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $complete$
BEGIN
  IF p_session_id IS NULL OR length(p_session_id) < 1 OR length(p_session_id) > 255
     OR p_checkout_url IS NULL OR p_checkout_url NOT LIKE 'https://checkout.stripe.com/%'
     OR p_session_expires_at IS NULL OR p_session_expires_at <= now() THEN
    RAISE EXCEPTION 'Invalid Stripe Checkout Session details'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.checkout_attempts
     SET status = 'ready',
         stripe_session_id = p_session_id,
         checkout_url = p_checkout_url,
         session_expires_at = p_session_expires_at,
         lease_token = NULL,
         lease_expires_at = NULL,
         last_error = NULL,
         updated_at = now()
   WHERE id = p_attempt_id
     AND status = 'creating'
     AND lease_token = p_lease_token;

  RETURN FOUND;
END;
$complete$;

REVOKE ALL ON FUNCTION public.claim_checkout_attempt(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_checkout_attempt(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_checkout_attempt(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_checkout_attempt(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ)
  TO service_role;

COMMENT ON TABLE public.checkout_attempts IS
  'Server-only durable Stripe Checkout attempts; session URLs and idempotency keys are sensitive.';
COMMENT ON FUNCTION public.claim_checkout_attempt(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) IS
  'Serializes checkout attempts per organization and reclaims stale attempts without changing Stripe idempotency keys.';
COMMENT ON FUNCTION public.complete_checkout_attempt(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ) IS
  'Marks only the current lease owner checkout attempt ready after Stripe Session creation.';
