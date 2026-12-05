CREATE TABLE IF NOT EXISTS public.contact_email_rate_limits (
  ip_hash text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  request_count integer NOT NULL DEFAULT 0,
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT contact_email_rate_limits_ip_hash_check
    CHECK (ip_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT contact_email_rate_limits_count_check
    CHECK (request_count >= 0)
);

ALTER TABLE public.contact_email_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.contact_email_rate_limits
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.contact_email_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_contact_email_rate_limit(
  p_ip_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_limit record;
  v_retry_after integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_ip_hash IS NULL OR p_ip_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid rate-limit key';
  END IF;

  INSERT INTO public.contact_email_rate_limits AS current_limit (
    ip_hash,
    window_started_at,
    request_count,
    blocked_until,
    updated_at
  )
  VALUES (
    p_ip_hash,
    pg_catalog.now(),
    1,
    NULL,
    pg_catalog.now()
  )
  ON CONFLICT (ip_hash)
  DO UPDATE SET
    window_started_at = CASE
      WHEN current_limit.window_started_at <= pg_catalog.now() - interval '1 hour'
        THEN pg_catalog.now()
      ELSE current_limit.window_started_at
    END,
    request_count = CASE
      WHEN current_limit.window_started_at <= pg_catalog.now() - interval '1 hour'
        THEN 1
      ELSE current_limit.request_count + 1
    END,
    blocked_until = CASE
      WHEN current_limit.window_started_at <= pg_catalog.now() - interval '1 hour'
        THEN NULL
      WHEN current_limit.request_count + 1 > 5
        THEN current_limit.window_started_at + interval '1 hour'
      ELSE current_limit.blocked_until
    END,
    updated_at = pg_catalog.now()
  RETURNING
    window_started_at,
    request_count,
    blocked_until
  INTO v_limit;

  IF v_limit.request_count > 5
     OR v_limit.blocked_until > pg_catalog.now() THEN
    v_retry_after := GREATEST(
      1,
      CEIL(EXTRACT(EPOCH FROM (v_limit.window_started_at + interval '1 hour' - pg_catalog.now())))::integer
    );

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', v_retry_after
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'allowed', true,
    'remaining', GREATEST(0, 5 - v_limit.request_count)
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.consume_contact_email_rate_limit(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_contact_email_rate_limit(text)
  TO service_role;
