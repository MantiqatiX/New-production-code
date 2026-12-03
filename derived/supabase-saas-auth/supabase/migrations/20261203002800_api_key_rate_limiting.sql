-- Migration 028: Distributed per-key API rate limiting.
-- Counters live in Postgres so limits are shared by every application instance.
-- Only the server service role can inspect or consume rate-limit buckets.

CREATE TABLE IF NOT EXISTS public.api_key_rate_limits (
  api_key_id UUID PRIMARY KEY
    REFERENCES public.api_keys(id) ON DELETE CASCADE,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.api_key_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_key_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.api_key_rate_limits TO service_role;

CREATE INDEX IF NOT EXISTS idx_api_key_rate_limits_updated
  ON public.api_key_rate_limits (updated_at);

CREATE OR REPLACE FUNCTION public.consume_api_key_rate_limit(
  p_api_key_id UUID,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $consume$
DECLARE
  v_window_started_at TIMESTAMPTZ;
  v_request_count INTEGER;
  v_reset_at TIMESTAMPTZ;
  v_allowed BOOLEAN;
  v_remaining INTEGER;
  v_retry_after INTEGER;
BEGIN
  IF p_api_key_id IS NULL
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 10000
     OR p_window_seconds IS NULL OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid API key rate-limit parameters'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.api_key_rate_limits (
    api_key_id, window_started_at, request_count, updated_at
  )
  VALUES (p_api_key_id, now(), 1, now())
  ON CONFLICT (api_key_id) DO UPDATE
    SET window_started_at = CASE
          WHEN public.api_key_rate_limits.window_started_at
                 <= now() - make_interval(secs => p_window_seconds)
          THEN now()
          ELSE public.api_key_rate_limits.window_started_at
        END,
        request_count = CASE
          WHEN public.api_key_rate_limits.window_started_at
                 <= now() - make_interval(secs => p_window_seconds)
          THEN 1
          ELSE LEAST(public.api_key_rate_limits.request_count + 1, p_limit + 1)
        END,
        updated_at = now()
  RETURNING window_started_at, request_count
       INTO v_window_started_at, v_request_count;

  v_reset_at := v_window_started_at + make_interval(secs => p_window_seconds);
  v_allowed := v_request_count <= p_limit;
  v_remaining := GREATEST(0, p_limit - v_request_count);
  v_retry_after := GREATEST(
    1,
    CEIL(EXTRACT(EPOCH FROM (v_reset_at - clock_timestamp())))::INTEGER
  );

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'limit', p_limit,
    'remaining', v_remaining,
    'reset_at', v_reset_at,
    'retry_after_seconds', CASE WHEN v_allowed THEN 0 ELSE v_retry_after END
  );
END;
$consume$;

REVOKE ALL ON FUNCTION public.consume_api_key_rate_limit(UUID, INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_key_rate_limit(UUID, INTEGER, INTEGER)
  TO service_role;

COMMENT ON TABLE public.api_key_rate_limits IS
  'Server-only fixed-window API key request counters; one shared bucket per API key.';
COMMENT ON FUNCTION public.consume_api_key_rate_limit(UUID, INTEGER, INTEGER) IS
  'Atomically consumes one request from a shared per-key fixed-window rate limit.';
