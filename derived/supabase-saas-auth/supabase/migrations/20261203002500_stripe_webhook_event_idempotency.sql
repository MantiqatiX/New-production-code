-- Migration 025: Persist and serialize Stripe webhook event processing.
-- This prevents duplicate deliveries from mutating billing records concurrently,
-- while allowing retries after a handler failure or an abandoned processing lease.

CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY CHECK (length(event_id) BETWEEN 1 AND 255),
  event_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('processing', 'processed', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  last_error TEXT
);

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.stripe_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stripe_webhook_events TO service_role;

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_status_received
  ON public.stripe_webhook_events (status, received_at);

CREATE OR REPLACE FUNCTION public.claim_stripe_webhook_event(
  p_event_id TEXT,
  p_event_type TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $claim$
DECLARE
  v_claimed_event_id TEXT;
  v_existing_status TEXT;
BEGIN
  IF p_event_id IS NULL OR length(p_event_id) < 1 OR length(p_event_id) > 255
     OR p_event_type IS NULL OR length(p_event_type) < 1 OR length(p_event_type) > 255 THEN
    RAISE EXCEPTION 'Invalid Stripe event identifier or type'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.stripe_webhook_events (
    event_id, event_type, status, attempt_count, locked_at
  )
  VALUES (
    p_event_id, p_event_type, 'processing', 1, now()
  )
  ON CONFLICT (event_id) DO UPDATE
    SET status = 'processing',
        attempt_count = public.stripe_webhook_events.attempt_count + 1,
        locked_at = now(),
        last_error = NULL,
        processed_at = NULL
  WHERE public.stripe_webhook_events.event_type = EXCLUDED.event_type
    AND (
      public.stripe_webhook_events.status = 'failed'
      OR (
        public.stripe_webhook_events.status = 'processing'
        AND public.stripe_webhook_events.locked_at < now() - interval '15 minutes'
      )
    )
  RETURNING event_id INTO v_claimed_event_id;

  IF v_claimed_event_id IS NOT NULL THEN
    RETURN 'claimed';
  END IF;

  SELECT status
    INTO v_existing_status
    FROM public.stripe_webhook_events
   WHERE event_id = p_event_id
     AND event_type = p_event_type;

  IF NOT FOUND THEN
    RETURN 'conflict';
  END IF;

  IF v_existing_status = 'processed' THEN
    RETURN 'processed';
  END IF;

  IF v_existing_status = 'processing' THEN
    RETURN 'in_progress';
  END IF;

  RETURN 'conflict';
END;
$claim$;

CREATE OR REPLACE FUNCTION public.complete_stripe_webhook_event(p_event_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $complete$
BEGIN
  UPDATE public.stripe_webhook_events
     SET status = 'processed',
         processed_at = now(),
         locked_at = NULL,
         last_error = NULL
   WHERE event_id = p_event_id
     AND status = 'processing';

  RETURN FOUND;
END;
$complete$;

CREATE OR REPLACE FUNCTION public.fail_stripe_webhook_event(
  p_event_id TEXT,
  p_error TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fail$
BEGIN
  UPDATE public.stripe_webhook_events
     SET status = 'failed',
         locked_at = NULL,
         last_error = left(coalesce(p_error, 'Unknown Stripe webhook failure'), 1000)
   WHERE event_id = p_event_id
     AND status = 'processing';

  RETURN FOUND;
END;
$fail$;

REVOKE ALL ON FUNCTION public.claim_stripe_webhook_event(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_stripe_webhook_event(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_stripe_webhook_event(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_stripe_webhook_event(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_stripe_webhook_event(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_stripe_webhook_event(TEXT, TEXT) TO service_role;

COMMENT ON TABLE public.stripe_webhook_events IS
  'Server-only Stripe event idempotency ledger; never expose it through tenant-facing APIs.';
COMMENT ON FUNCTION public.claim_stripe_webhook_event(TEXT, TEXT) IS
  'Atomically claims a Stripe event and returns claimed, processed, in_progress, or conflict.';
