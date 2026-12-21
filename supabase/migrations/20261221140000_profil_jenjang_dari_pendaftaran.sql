-- Jenjang/kelas opsional dari formulir pendaftaran (metadata
-- auth) disalin ke profil saat akun dibuat, dengan validasi
-- kombinasi. Metadata tidak valid -> profil tetap dibuat
-- tanpa jenjang (banner onboarding jadi cadangan), pendaftaran
-- tidak pernah gagal gara-gara metadata ini.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  user_name text;
  v_referral_code text;
  v_referral_code_id uuid;
  v_referrer_user_id uuid;
  v_level text;
  v_grade integer;
BEGIN
  user_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    ''
  );

  v_level := upper(trim(COALESCE(
    NEW.raw_user_meta_data ->> 'education_level', ''
  )));
  BEGIN
    v_grade := NULLIF(
      NEW.raw_user_meta_data ->> 'grade', ''
    )::integer;
  EXCEPTION WHEN others THEN
    v_grade := NULL;
  END;

  IF NOT (
    (v_level = 'SD' AND v_grade BETWEEN 1 AND 6) OR
    (v_level = 'SMP' AND v_grade BETWEEN 7 AND 9) OR
    (v_level IN ('SMA', 'SMK') AND v_grade BETWEEN 10 AND 12)
  ) THEN
    v_level := NULL;
    v_grade := NULL;
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    name,
    full_name,
    role,
    plan,
    is_premium,
    education_level,
    grade
  )
  VALUES (
    NEW.id,
    NEW.email,
    user_name,
    user_name,
    'student',
    'Free',
    false,
    v_level,
    v_grade
  )
  ON CONFLICT (id) DO NOTHING;

  v_referral_code := NULLIF(
    upper(trim(COALESCE(
      NEW.raw_user_meta_data ->> 'referral_code',
      ''
    ))),
    ''
  );

  IF v_referral_code IS NOT NULL THEN
    SELECT
      rc.id,
      rc.user_id
    INTO
      v_referral_code_id,
      v_referrer_user_id
    FROM public.referral_codes rc
    JOIN public.profiles p
      ON p.id = rc.user_id
    WHERE upper(rc.code) = v_referral_code
      AND lower(COALESCE(p.role, '')) = 'student'
    LIMIT 1;

    IF FOUND
       AND v_referrer_user_id IS DISTINCT FROM NEW.id THEN
      INSERT INTO public.referrals (
        referrer_user_id,
        referred_user_id,
        referral_code_id,
        status
      )
      VALUES (
        v_referrer_user_id,
        NEW.id,
        v_referral_code_id,
        'pending'
      )
      ON CONFLICT (referred_user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
