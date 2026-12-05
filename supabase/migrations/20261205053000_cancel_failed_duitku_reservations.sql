-- Release promo reservations and close the local transaction when Duitku
-- definitively rejects an inquiry before an invoice is created.
CREATE OR REPLACE FUNCTION public.cancel_duitku_transaction_reservation(
  p_user_id uuid,
  p_merchant_order_id text,
  p_failure_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_transaction record;
  v_payment record;
  v_failure_code text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_user_id IS NULL
     OR NULLIF(pg_catalog.btrim(p_merchant_order_id), '') IS NULL THEN
    RAISE EXCEPTION 'Invalid reservation cancellation parameters';
  END IF;

  v_failure_code := LEFT(
    COALESCE(NULLIF(pg_catalog.btrim(p_failure_code), ''), 'INQUIRY_FAILED'),
    60
  );

  PERFORM pg_catalog.pg_advisory_xact_lock(
    721041,
    pg_catalog.hashtext(p_user_id::text)
  );

  SELECT id, status, paid_at, metadata
  INTO v_transaction
  FROM public.transactions
  WHERE invoice_number = pg_catalog.btrim(p_merchant_order_id)
    AND payment_provider = 'duitku'
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Duitku reservation not found';
  END IF;

  IF v_transaction.paid_at IS NOT NULL
     OR pg_catalog.lower(COALESCE(v_transaction.status, ''))
        IN ('settlement', 'success', 'paid', 'completed') THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'cancelled', false,
      'already_paid', true
    );
  END IF;

  IF v_transaction.status <> 'pending' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'cancelled', false,
      'status_changed', true
    );
  END IF;

  -- Do not cancel an invoice that Duitku has already created.
  IF COALESCE(v_transaction.metadata->>'reservation_status', '') <> 'reserved' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'cancelled', false,
      'invoice_created', true
    );
  END IF;

  SELECT id, status
  INTO v_payment
  FROM public.payment_transactions
  WHERE merchant_order_id = pg_catalog.btrim(p_merchant_order_id)
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Duitku payment detail not found';
  END IF;

  UPDATE public.transactions
  SET
    status = 'failed',
    metadata = COALESCE(metadata, '{}'::jsonb) ||
      pg_catalog.jsonb_build_object(
        'reservation_status', 'failed_before_invoice',
        'reservation_failure_code', v_failure_code
      )
  WHERE id = v_transaction.id
    AND status = 'pending'
    AND paid_at IS NULL;

  UPDATE public.payment_transactions
  SET
    status = 'failed',
    raw_response = COALESCE(raw_response, '{}'::jsonb) ||
      pg_catalog.jsonb_build_object(
        'reservation_failure_code', v_failure_code
      ),
    updated_at = pg_catalog.now()
  WHERE id = v_payment.id
    AND status = 'pending';

  UPDATE public.promo_redemptions
  SET status = 'cancelled'
  WHERE invoice_number = pg_catalog.btrim(p_merchant_order_id)
    AND user_id = p_user_id
    AND status = 'reserved';

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'cancelled', true,
    'failure_code', v_failure_code
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.cancel_duitku_transaction_reservation(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_duitku_transaction_reservation(uuid, text, text)
  TO service_role;
