CREATE OR REPLACE FUNCTION public.admin_set_user_premium(
  target_user_id uuid,
  premium_status boolean,
  expiry_date timestamp with time zone DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.is_gradeup_admin() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya admin yang dapat mengubah Premium.';
  END IF;

  IF premium_status IS TRUE
     AND (expiry_date IS NULL OR expiry_date <= pg_catalog.now()) THEN
    RAISE EXCEPTION 'Tanggal berakhir Premium harus berada di masa depan.';
  END IF;

  UPDATE public.profiles
  SET
    is_premium = premium_status,
    plan = CASE
      WHEN premium_status IS TRUE THEN 'Premium'
      ELSE 'Free'
    END,
    premium_until = CASE
      WHEN premium_status IS TRUE THEN expiry_date
      ELSE NULL
    END,
    updated_at = pg_catalog.now()
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengguna tidak ditemukan.';
  END IF;
END;
$function$;