-- Perbaikan keamanan hasil audit 26 Des 2026 (batch terkoordinasi).
-- 1) get_tka_practice_questions dibatasi kategori TKA, jenjang profil,
--    dan hak gratis-vs-Premium yang sama dengan get_tka_latihan_set.
-- 2) Tukar kode bonus: maks 5 gagal/jam/akun + pesan gagal generik.
-- 3) Reservasi pembayaran: maks 3 pending aktif + 10 pembuatan/jam/user.
-- 4) Cabut EXECUTE RPC legacy + fungsi trigger dari anon/authenticated.
-- 5) Audit write manage_course_lifecycle + pembersihan user tidak aktif
--    (admin_record_refund sudah menulis audit, diverifikasi 26 Des 2026).
-- 6) push_subscriptions: insert/update langsung dicabut (frontend hanya
--    memakai claim_push_subscription untuk menulis, select/delete sendiri).


create or replace function public.get_tka_practice_questions(
  p_category text default 'TKA Matematika'::text,
  p_grade integer default 6,
  p_limit integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 20));
  v_per_level integer := greatest(1, v_limit / 5);
  v_rows jsonb := '[]'::jsonb;
  v_topup jsonb;
  v_profile record;
  v_is_admin boolean := false;
  v_is_premium boolean := false;
  v_allowed_grade integer;
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  -- Hanya kategori TKA yang sah; kategori bebas (mis. mapel reguler
  -- Premium) tidak pernah dilayani RPC ini.
  if p_category is null
     or p_category not in ('TKA Matematika', 'TKA Bahasa Indonesia', 'TKA Bahasa Inggris')
     or p_grade is null
     or p_grade not in (6, 9, 12) then
    return '[]'::jsonb;
  end if;

  select pr.role, pr.plan, pr.is_premium, pr.premium_until,
         pr.education_level, pr.grade
    into v_profile
    from public.profiles pr
   where pr.id = auth.uid();

  if not found then
    return '[]'::jsonb;
  end if;

  v_is_admin := v_profile.role = 'admin';
  v_is_premium := v_is_admin or (
    v_profile.plan = 'Premium'
    and v_profile.is_premium is true
    and v_profile.premium_until > pg_catalog.now()
  );

  -- Kelas TKA harus sesuai jenjang profil: SD->6, SMP->9, SMA->12.
  -- Profil belum mengisi jenjang/kelas tidak dilayani (halaman kuis
  -- menampilkan soal contoh), admin bebas.
  v_allowed_grade := case
    when v_profile.education_level = 'SD' or v_profile.grade between 1 and 6 then 6
    when v_profile.education_level = 'SMP' or v_profile.grade between 7 and 9 then 9
    when v_profile.education_level in ('SMA', 'SMK') or v_profile.grade between 10 and 12 then 12
    else null
  end;

  if not v_is_admin and (v_allowed_grade is null or p_grade <> v_allowed_grade) then
    return '[]'::jsonb;
  end if;

  -- Soal hanya dari paket Latihan TKA terbit kategori+kelas ini.
  -- Non-Premium hanya paket gratis / judul anchor gratis yang sama
  -- persis dengan get_tka_latihan_set; paket Tryout tidak ikut.
  select coalesce(pg_catalog.jsonb_agg(item order by level_sort), '[]'::jsonb)
    into v_rows
    from (
      select pg_catalog.jsonb_build_object(
               'id', q.id, 'category', q.category, 'grade', q.grade,
               'question_text', q.question_text, 'options', q.options,
               'image_url', q.image_url, 'image_alt', q.image_alt,
               'question_type', q.question_type, 'level', q.level,
               'indicator', q.indicator, 'statements', q.statements,
               'correct_answers', q.correct_answers,
               'correct_answer', q.correct_answer,
               'explanation', q.explanation
             ) as item,
             lv.l as level_sort
        from (values (1), (2), (3), (4), (5)) as lv(l)
        cross join lateral (
          select q2.*
            from public.questions q2
            join public.exam_packages p on p.id = q2.exam_package_id
           where p.category = p_category
             and p.grade = p_grade
             and p.type = 'Latihan'
             and p.title like 'Latihan TKA%'
             and p.is_active is true
             and p.is_published is true
             and p.status = 'Published'
             and q2.level = lv.l
             and (
               v_is_premium
               or p.premium is not true
               or p.title in (
                 'Latihan TKA: Pecahan Senilai — Mudah',
                 'Latihan TKA P1: Pecahan Senilai — Mudah',
                 'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut',
                 'Latihan TKA SMP Matematika T01 Mudah: Bilangan Real dan Perbandingan',
                 'Latihan TKA SMP BI B01 Mudah: Mangrove, Benteng Alami Pesisir',
                 'Latihan TKA SMA Matematika M01 Bilangan Real dan Operasinya — Mudah',
                 'Latihan TKA SMA Bahasa Indonesia B01 Mangrove, Benteng Pesisir Nusantara — Mudah',
                 'Latihan TKA SMA Bahasa Inggris E01 The Old Library on the Hill — Mudah'
               )
             )
           order by pg_catalog.random()
           limit v_per_level
        ) q
    ) picked;

  if pg_catalog.jsonb_array_length(v_rows) < v_limit then
    select coalesce(
             pg_catalog.jsonb_agg(item order by level_sort, random_order),
             '[]'::jsonb)
      into v_topup
      from (
        select pg_catalog.jsonb_build_object(
                 'id', q.id, 'category', q.category, 'grade', q.grade,
                 'question_text', q.question_text, 'options', q.options,
                 'image_url', q.image_url, 'image_alt', q.image_alt,
                 'question_type', q.question_type, 'level', q.level,
                 'indicator', q.indicator, 'statements', q.statements,
                 'correct_answers', q.correct_answers,
                 'correct_answer', q.correct_answer,
                 'explanation', q.explanation
               ) as item,
               coalesce(q.level, 99) as level_sort,
               pg_catalog.random() as random_order
          from public.questions q
          join public.exam_packages p on p.id = q.exam_package_id
         where p.category = p_category
           and p.grade = p_grade
           and p.type = 'Latihan'
           and p.title like 'Latihan TKA%'
           and p.is_active is true
           and p.is_published is true
           and p.status = 'Published'
           and (
             v_is_premium
             or p.premium is not true
             or p.title in (
               'Latihan TKA: Pecahan Senilai — Mudah',
               'Latihan TKA P1: Pecahan Senilai — Mudah',
               'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut',
               'Latihan TKA SMP Matematika T01 Mudah: Bilangan Real dan Perbandingan',
               'Latihan TKA SMP BI B01 Mudah: Mangrove, Benteng Alami Pesisir',
               'Latihan TKA SMA Matematika M01 Bilangan Real dan Operasinya — Mudah',
               'Latihan TKA SMA Bahasa Indonesia B01 Mangrove, Benteng Pesisir Nusantara — Mudah',
               'Latihan TKA SMA Bahasa Inggris E01 The Old Library on the Hill — Mudah'
             )
           )
           and not (q.id::text = any (
             select elem->>'id'
               from pg_catalog.jsonb_array_elements(v_rows) as elem
           ))
         order by level_sort, random_order
         limit v_limit - pg_catalog.jsonb_array_length(v_rows)
      ) topup;

    if v_topup is not null and pg_catalog.jsonb_array_length(v_topup) > 0 then
      v_rows := v_rows || v_topup;
    end if;
  end if;

  return v_rows;
end;
$function$;

revoke execute on function public.get_tka_practice_questions(text, integer, integer) from public, anon;
grant execute on function public.get_tka_practice_questions(text, integer, integer) to authenticated;


create table if not exists public.premium_bonus_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists premium_bonus_attempts_user_time_idx
  on public.premium_bonus_attempts (user_id, attempted_at desc);
create index if not exists premium_bonus_attempts_time_idx
  on public.premium_bonus_attempts (attempted_at);
alter table public.premium_bonus_attempts enable row level security;
revoke all on table public.premium_bonus_attempts from public, anon, authenticated;
grant all on table public.premium_bonus_attempts to service_role;

CREATE OR REPLACE FUNCTION public.redeem_premium_bonus_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := (select auth.uid());
  v_code text;
  v_bonus record;
  v_profile record;
  v_total_uses bigint;
  v_user_uses bigint;
  v_now timestamptz := pg_catalog.now();
  v_premium_until timestamptz;
  v_redemption_id uuid;
begin
  if v_user_id is null then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'not_logged_in',
      'message', 'Silakan login terlebih dahulu, lalu tukarkan kode bonus pada akun yang akan menerima Premium.'
    );
  end if;

  -- Rate limit: maks 5 percobaan gagal per jam per akun.
  -- Percobaan lama dibersihkan agar tabel tetap hemat.
  delete from public.premium_bonus_attempts
   where attempted_at < v_now - interval '7 days';

  if (select count(*) from public.premium_bonus_attempts
       where user_id = v_user_id
         and attempted_at >= v_now - interval '1 hour') >= 5 then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'rate_limited',
      'message', 'Terlalu banyak percobaan. Silakan coba lagi setelah satu jam.'
    );
  end if;

  v_code := nullif(
    pg_catalog.upper(pg_catalog.btrim(coalesce(p_code, ''))),
    ''
  );

  if v_code is null or length(v_code) > 40 then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  -- Serialkan penukaran kode yang sama: penukaran bersamaan
  -- antre di sini sehingga hitungan kuota tidak bisa dilewati
  -- dua siswa sekaligus. Kunci lepas otomatis di akhir transaksi.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('gradeup_premium_bonus:' || v_code)
  );

  select *
    into v_bonus
    from public.premium_bonus_codes
   where pg_catalog.upper(code) = v_code
   for update;

  if not found then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  if v_bonus.is_active is not true then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  if v_bonus.starts_at is not null and v_bonus.starts_at > v_now then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  if v_bonus.ends_at is not null and v_bonus.ends_at <= v_now then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  if v_bonus.assigned_user_id is not null
     and v_bonus.assigned_user_id <> v_user_id then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  if v_bonus.premium_days is null
     or v_bonus.premium_days < 1
     or v_bonus.premium_days > 3650 then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  -- Kunci profil: Premium tidak tertimpa penukaran/pembayaran
  -- lain yang berjalan bersamaan pada akun yang sama.
  select id, email, premium_until
    into v_profile
    from public.profiles
   where id = v_user_id
   for update;

  if not found then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  -- Kuota total.
  select count(*)
    into v_total_uses
    from public.premium_bonus_redemptions
   where bonus_code_id = v_bonus.id;

  if v_bonus.max_uses is not null
     and v_total_uses >= v_bonus.max_uses then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  -- Batas per akun (untuk kode buku: 1x per akun).
  select count(*)
    into v_user_uses
    from public.premium_bonus_redemptions
   where bonus_code_id = v_bonus.id
     and user_id = v_user_id;

  if v_user_uses >= v_bonus.max_uses_per_user then
    insert into public.premium_bonus_attempts (user_id) values (v_user_id);
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  -- Perpanjangan pola pembayaran: Premium aktif bertambah,
  -- Premium habis/belum pernah mulai dari sekarang.
  v_premium_until :=
    greatest(coalesce(v_profile.premium_until, v_now), v_now)
    + pg_catalog.make_interval(days => v_bonus.premium_days);

  insert into public.premium_bonus_redemptions (
    bonus_code_id,
    user_id,
    premium_days,
    premium_until_before,
    premium_until_after
  )
  values (
    v_bonus.id,
    v_user_id,
    v_bonus.premium_days,
    v_profile.premium_until,
    v_premium_until
  )
  returning id into v_redemption_id;

  update public.profiles
     set is_premium = true,
         plan = 'Premium',
         premium_until = v_premium_until,
         updated_at = v_now
   where id = v_user_id;

  perform public.admin_audit_write(
    'tukar_kode_bonus_premium',
    v_bonus.id::text,
    pg_catalog.jsonb_build_object(
      'user_id', v_user_id,
      'bonus_code_id', v_bonus.id,
      'redemption_id', v_redemption_id,
      'premium_days', v_bonus.premium_days,
      'premium_until_before', v_profile.premium_until,
      'premium_until_after', v_premium_until,
      'total_uses_after', v_total_uses + 1,
      'max_uses', v_bonus.max_uses
    )
  );

  return pg_catalog.jsonb_build_object(
    'success', true,
    'code', v_bonus.code,
    'premium_days', v_bonus.premium_days,
    'premium_until', v_premium_until,
    -- Tanggal akhir diformat Bahasa Indonesia oleh frontend
    -- dari premium_until di atas.
    'message', 'Berhasil! Premium Anda bertambah '
      || v_bonus.premium_days
      || ' hari. Selamat belajar!'
  );
end;
$function$
;
revoke execute on function public.redeem_premium_bonus_code(text) from public, anon;
grant execute on function public.redeem_premium_bonus_code(text) to authenticated;

CREATE OR REPLACE FUNCTION public.reserve_duitku_transaction(p_user_id uuid, p_plan_id uuid, p_merchant_order_id text, p_amount numeric, p_payment_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_plan record;
  v_profile_id uuid;
  v_transaction_id uuid;
  v_payment_transaction_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_user_id IS NULL
     OR p_plan_id IS NULL
     OR NULLIF(btrim(p_merchant_order_id), '') IS NULL
     OR p_amount IS NULL
     OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid transaction parameters';
  END IF;

  -- Lock bersama per pengguna.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    721041,
    pg_catalog.hashtext(p_user_id::text)
  );

  -- Kunci profil selama reservasi.
  SELECT id
  INTO v_profile_id
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;


  -- Batas invoice: maks 3 pending aktif dan 10 pembuatan per jam
  -- per pengguna (pending >1 hari dianggap kedaluwarsa, sama dengan
  -- expire_stale_pending_payments).
  IF (SELECT count(*) FROM public.transactions t
       WHERE t.user_id = p_user_id
         AND t.payment_provider = 'duitku'
         AND t.status = 'pending'
         AND t.created_at >= pg_catalog.now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'PAYMENT_PENDING_LIMIT';
  END IF;

  IF (SELECT count(*) FROM public.transactions t
       WHERE t.user_id = p_user_id
         AND t.payment_provider = 'duitku'
         AND t.created_at >= pg_catalog.now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'PAYMENT_RATE_LIMIT';
  END IF;

  -- Pastikan invoice belum pernah digunakan.
  IF EXISTS (
    SELECT 1
    FROM public.payment_transactions
    WHERE merchant_order_id = btrim(p_merchant_order_id)
  ) OR EXISTS (
    SELECT 1
    FROM public.transactions
    WHERE invoice_number = btrim(p_merchant_order_id)
      AND payment_provider = 'duitku'
  ) THEN
    RAISE EXCEPTION 'Merchant order ID already exists';
  END IF;

  -- Validasi paket Premium.
  SELECT id, name, code, price, duration_months
  INTO v_plan
  FROM public.premium_plans
  WHERE id = p_plan_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active premium plan not found';
  END IF;

  IF round(v_plan.price) IS DISTINCT FROM p_amount THEN
    RAISE EXCEPTION 'Payment amount mismatch';
  END IF;

  IF v_plan.duration_months IS NULL
     OR v_plan.duration_months <= 0 THEN
    RAISE EXCEPTION 'Invalid subscription duration';
  END IF;

  -- Reservasi transaksi utama.
  INSERT INTO public.transactions (
    user_id,
    amount,
    gross_amount,
    status,
    type,
    invoice_number,
    plan_id,
    plan_name,
    duration_months,
    payment_provider,
    payment_method,
    metadata
  )
  VALUES (
    p_user_id,
    p_amount,
    p_amount,
    'pending',
    'subscription',
    btrim(p_merchant_order_id),
    p_plan_id,
    v_plan.name,
    v_plan.duration_months,
    'duitku',
    NULLIF(btrim(p_payment_method), ''),
    pg_catalog.jsonb_build_object(
      'provider', 'duitku',
      'merchant_order_id', btrim(p_merchant_order_id),
      'plan_code', v_plan.code,
      'reservation_status', 'reserved'
    )
  )
  RETURNING id INTO v_transaction_id;

  -- Reservasi detail pembayaran.
  -- payment_url sengaja NULL sampai Duitku merespons.
  INSERT INTO public.payment_transactions (
    user_id,
    plan_id,
    merchant_order_id,
    amount,
    status,
    payment_method,
    payment_url,
    raw_response
  )
  VALUES (
    p_user_id,
    p_plan_id,
    btrim(p_merchant_order_id),
    p_amount,
    'pending',
    NULLIF(btrim(p_payment_method), ''),
    NULL,
    '{}'::jsonb
  )
  RETURNING id INTO v_payment_transaction_id;

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'reserved', true,
    'transaction_id', v_transaction_id,
    'payment_transaction_id', v_payment_transaction_id,
    'merchant_order_id', btrim(p_merchant_order_id)
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.reserve_duitku_transaction_with_promo(p_user_id uuid, p_plan_id uuid, p_merchant_order_id text, p_payment_method text, p_promo_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_plan record;
  v_promo record;

  v_base_amount numeric;
  v_discount_amount numeric := 0;
  v_final_amount numeric;

  v_total_uses bigint;
  v_user_uses bigint;

  v_transaction_id uuid;
  v_payment_transaction_id uuid;
  v_redemption_id uuid;

  v_code text;
BEGIN
  -- Hanya service role yang boleh menjalankan RPC ini.
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_user_id IS NULL
     OR p_plan_id IS NULL
     OR NULLIF(btrim(p_merchant_order_id), '') IS NULL
     OR length(btrim(p_merchant_order_id)) > 150 THEN
    RAISE EXCEPTION 'Invalid transaction parameters';
  END IF;

  -- Lock pengguna.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    721041,
    pg_catalog.hashtext(p_user_id::text)
  );

  PERFORM 1
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;


  -- Batas invoice: maks 3 pending aktif dan 10 pembuatan per jam
  -- per pengguna (pending >1 hari dianggap kedaluwarsa, sama dengan
  -- expire_stale_pending_payments).
  IF (SELECT count(*) FROM public.transactions t
       WHERE t.user_id = p_user_id
         AND t.payment_provider = 'duitku'
         AND t.status = 'pending'
         AND t.created_at >= pg_catalog.now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'PAYMENT_PENDING_LIMIT';
  END IF;

  IF (SELECT count(*) FROM public.transactions t
       WHERE t.user_id = p_user_id
         AND t.payment_provider = 'duitku'
         AND t.created_at >= pg_catalog.now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'PAYMENT_RATE_LIMIT';
  END IF;

  -- Pastikan invoice belum pernah digunakan.
  IF EXISTS (
    SELECT 1
    FROM public.payment_transactions
    WHERE merchant_order_id = btrim(p_merchant_order_id)
  ) OR EXISTS (
    SELECT 1
    FROM public.transactions
    WHERE invoice_number = btrim(p_merchant_order_id)
      AND payment_provider = 'duitku'
  ) THEN
    RAISE EXCEPTION 'Merchant order ID already exists';
  END IF;

  -- Ambil dan kunci paket Premium.
  SELECT
    id,
    name,
    code,
    price,
    duration_months
  INTO v_plan
  FROM public.premium_plans
  WHERE id = p_plan_id
    AND is_active = true
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active premium plan not found';
  END IF;

  v_base_amount := pg_catalog.round(v_plan.price);

  IF v_base_amount IS NULL
     OR v_base_amount <= 0
     OR v_plan.duration_months IS NULL
     OR v_plan.duration_months <= 0 THEN
    RAISE EXCEPTION 'Invalid premium plan configuration';
  END IF;

  v_code := NULLIF(
    pg_catalog.upper(btrim(COALESCE(p_promo_code, ''))),
    ''
  );

  -- Validasi dan reservasi kode promo.
  IF v_code IS NOT NULL THEN

    SELECT *
    INTO v_promo
    FROM public.promo_codes
    WHERE pg_catalog.upper(code) = v_code
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PROMO_NOT_FOUND';
    END IF;

    IF v_promo.is_active IS NOT TRUE THEN
      RAISE EXCEPTION 'PROMO_INACTIVE';
    END IF;

    IF v_promo.starts_at IS NOT NULL
       AND v_promo.starts_at > pg_catalog.now() THEN
      RAISE EXCEPTION 'PROMO_NOT_STARTED';
    END IF;

    IF v_promo.ends_at IS NOT NULL
       AND v_promo.ends_at <= pg_catalog.now() THEN
      RAISE EXCEPTION 'PROMO_EXPIRED';
    END IF;

    IF v_promo.assigned_user_id IS NOT NULL
       AND v_promo.assigned_user_id <> p_user_id THEN
      RAISE EXCEPTION 'PROMO_NOT_ASSIGNED';
    END IF;

    IF v_base_amount < v_promo.min_transaction_amount THEN
      RAISE EXCEPTION 'PROMO_MINIMUM_NOT_MET';
    END IF;

    IF v_promo.discount_type NOT IN ('percent', 'fixed')
       OR v_promo.discount_value <= 0 THEN
      RAISE EXCEPTION 'PROMO_INVALID_CONFIGURATION';
    END IF;

    -- Hitung penggunaan global.
    SELECT COUNT(*)
    INTO v_total_uses
    FROM public.promo_redemptions
    WHERE promo_code_id = v_promo.id
      AND status IN ('reserved', 'used');

    IF v_promo.max_uses IS NOT NULL
       AND v_total_uses >= v_promo.max_uses THEN
      RAISE EXCEPTION 'PROMO_USAGE_LIMIT_REACHED';
    END IF;

    -- Hitung penggunaan per pengguna.
    SELECT COUNT(*)
    INTO v_user_uses
    FROM public.promo_redemptions
    WHERE promo_code_id = v_promo.id
      AND user_id = p_user_id
      AND status IN ('reserved', 'used');

    IF v_user_uses >= v_promo.max_uses_per_user THEN
      RAISE EXCEPTION 'PROMO_USER_LIMIT_REACHED';
    END IF;

    -- Hitung diskon.
    IF v_promo.discount_type = 'percent' THEN
      IF v_promo.discount_value > 100 THEN
        RAISE EXCEPTION 'PROMO_INVALID_PERCENTAGE';
      END IF;

      v_discount_amount := pg_catalog.round(
        v_base_amount * v_promo.discount_value / 100
      );
    ELSE
      v_discount_amount := pg_catalog.round(
        v_promo.discount_value
      );
    END IF;

    -- Terapkan batas diskon maksimal.
    IF v_promo.max_discount_amount IS NOT NULL THEN
      v_discount_amount := LEAST(
        v_discount_amount,
        v_promo.max_discount_amount
      );
    END IF;

    IF v_discount_amount <= 0
       OR v_discount_amount >= v_base_amount THEN
      RAISE EXCEPTION 'PROMO_INVALID_DISCOUNT_AMOUNT';
    END IF;
  END IF;

  v_final_amount := v_base_amount - v_discount_amount;

  IF v_final_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid final payment amount';
  END IF;

  -- Simpan transaksi.
  INSERT INTO public.transactions (
    user_id,
    amount,
    gross_amount,
    discount_amount,
    status,
    type,
    invoice_number,
    plan_id,
    plan_name,
    duration_months,
    payment_provider,
    payment_method,
    metadata
  )
  VALUES (
    p_user_id,
    v_final_amount,
    v_base_amount,
    v_discount_amount,
    'pending',
    'subscription',
    btrim(p_merchant_order_id),
    p_plan_id,
    v_plan.name,
    v_plan.duration_months,
    'duitku',
    NULLIF(btrim(p_payment_method), ''),
    pg_catalog.jsonb_build_object(
      'provider', 'duitku',
      'merchant_order_id', btrim(p_merchant_order_id),
      'plan_code', v_plan.code,
      'reservation_status', 'reserved',
      'original_amount', v_base_amount,
      'discount_amount', v_discount_amount,
      'final_amount', v_final_amount,
      'promo_code', v_code
    )
  )
  RETURNING id INTO v_transaction_id;

  -- Simpan detail pembayaran dengan nominal akhir.
  INSERT INTO public.payment_transactions (
    user_id,
    plan_id,
    merchant_order_id,
    amount,
    status,
    payment_method,
    payment_url,
    raw_response
  )
  VALUES (
    p_user_id,
    p_plan_id,
    btrim(p_merchant_order_id),
    v_final_amount,
    'pending',
    NULLIF(btrim(p_payment_method), ''),
    NULL,
    '{}'::jsonb
  )
  RETURNING id INTO v_payment_transaction_id;

  -- Reservasi promo hanya jika kode benar-benar digunakan.
  IF v_code IS NOT NULL THEN
    INSERT INTO public.promo_redemptions (
      promo_code_id,
      user_id,
      invoice_number,
      discount_amount,
      status
    )
    VALUES (
      v_promo.id,
      p_user_id,
      btrim(p_merchant_order_id),
      v_discount_amount,
      'reserved'
    )
    RETURNING id INTO v_redemption_id;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'reserved', true,
    'transaction_id', v_transaction_id,
    'payment_transaction_id', v_payment_transaction_id,
    'redemption_id', v_redemption_id,
    'merchant_order_id', btrim(p_merchant_order_id),
    'original_amount', v_base_amount,
    'discount_amount', v_discount_amount,
    'payment_amount', v_final_amount,
    'promo_code', v_code
  );
END;
$function$
;


revoke execute on function public.get_exam_questions(uuid) from public, anon, authenticated;
revoke execute on function public.count_online_on_register() from public, anon, authenticated;
revoke execute on function public.mark_online_on_register() from public, anon, authenticated;
revoke execute on function public.phase2_signup_grant() from public, anon, authenticated;
revoke execute on function public.push_chat_to_admins() from public, anon, authenticated;
revoke execute on function public.push_signup_to_admins() from public, anon, authenticated;
revoke execute on function public.trim_push_subscriptions() from public, anon, authenticated;
-- is_gradeup_admin SENGAJA tidak disentuh (dipakai policy RLS).

CREATE OR REPLACE FUNCTION public.manage_course_lifecycle(p_course_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_course_id UUID;
    v_course_title TEXT;
    v_has_activity BOOLEAN := FALSE;
BEGIN
    -- 1. Validasi pengguna
    IF auth.uid() IS NULL
       OR NOT public.is_gradeup_admin() THEN
        RAISE EXCEPTION 'Akses ditolak. Hanya admin GradeUp yang dapat mengelola kursus.';
    END IF;

    -- 2. Validasi tindakan
    IF p_action NOT IN ('archive', 'delete') THEN
        RAISE EXCEPTION 'Tindakan tidak valid. Gunakan archive atau delete.';
    END IF;

    -- 3. Kunci kursus agar tidak diubah bersamaan
    SELECT id, title
    INTO v_course_id, v_course_title
    FROM public.courses
    WHERE id = p_course_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kursus tidak ditemukan.';
    END IF;

    -- 4. Proses pengarsipan
    IF p_action = 'archive' THEN

        UPDATE public.courses
        SET status = 'Archived'
        WHERE id = p_course_id;

        PERFORM public.admin_audit_write(
            'arsip_kursus', p_course_id::text,
            pg_catalog.jsonb_build_object('course_title', v_course_title));

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', 'archive',
            'course_id', p_course_id,
            'course_title', v_course_title,
            'message', 'Kursus berhasil diarsipkan.'
        );

    END IF;

    -- 5. Periksa seluruh aktivitas siswa
    SELECT EXISTS (
        SELECT 1
        FROM public.course_modules m
        JOIN public.course_lessons l
            ON l.module_id = m.id
        WHERE m.course_id = p_course_id
        AND (
            EXISTS (
                SELECT 1
                FROM public.lesson_progress lp
                WHERE lp.lesson_id = l.id
            )
            OR EXISTS (
                SELECT 1
                FROM public.xp_transactions xt
                WHERE xt.lesson_id = l.id
            )
            OR EXISTS (
                SELECT 1
                FROM public.lesson_assessments a
                JOIN public.lesson_assessment_attempts at
                    ON at.assessment_id = a.id
                WHERE a.lesson_id = l.id
            )
            OR EXISTS (
                SELECT 1
                FROM public.lesson_sections s
                JOIN public.lesson_section_progress sp
                    ON sp.section_id = s.id
                WHERE s.lesson_id = l.id
            )
        )
    )
    INTO v_has_activity;

    IF v_has_activity THEN
        RAISE EXCEPTION
            'COURSE_HAS_STUDENT_ACTIVITY: Kursus memiliki riwayat belajar, XP, atau pengerjaan asesmen. Arsipkan kursus agar riwayat siswa tetap aman.';
    END IF;

    -- 6. Hapus lesson terlebih dahulu.
    -- Data sections, assessments, bookmarks, dan data turunan
    -- mengikuti aturan Foreign Key yang sudah ada.
    DELETE FROM public.course_lessons
    WHERE module_id IN (
        SELECT id
        FROM public.course_modules
        WHERE course_id = p_course_id
    );

    -- 7. Hapus modul setelah seluruh lesson terhapus.
    DELETE FROM public.course_modules
    WHERE course_id = p_course_id;

    -- 8. Hapus kursus.
    -- Student favorites mengikuti ON DELETE CASCADE.
    DELETE FROM public.courses
    WHERE id = p_course_id;

    PERFORM public.admin_audit_write(
        'hapus_kursus', p_course_id::text,
        pg_catalog.jsonb_build_object('course_title', v_course_title));

    RETURN jsonb_build_object(
        'success', TRUE,
        'action', 'delete',
        'course_id', p_course_id,
        'course_title', v_course_title,
        'message', 'Kursus dan seluruh materi turunannya berhasil dihapus.'
    );

END;
$function$
;

CREATE OR REPLACE FUNCTION public.inactive_cleanup_core()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_enabled boolean;
  v_months integer;
  v_kandidat record;
  v_terhapus jsonb := '[]'::jsonb;
  v_gagal integer := 0;
begin
  select c.enabled, c.months into v_enabled, v_months
  from public.inactive_cleanup_config() c;

  if not v_enabled then
    perform public.admin_audit_write(
      'pembersihan_user_tidak_aktif', 'inactive_cleanup',
      pg_catalog.jsonb_build_object(
        'deleted_count', 0, 'failed_count', 0,
        'skipped', true, 'months', v_months));
    return jsonb_build_object(
      'deleted_count', 0,
      'deleted', '[]'::jsonb,
      'failed_count', 0,
      'skipped', true,
      'enabled', false,
      'months', v_months
    );
  end if;

  for v_kandidat in
    select * from public.inactive_cleanup_candidates(v_months)
  loop
    begin
      -- Lepaskan kode promo dari pengguna (kode tetap ada).
      update public.promo_codes
         set assigned_user_id = null
       where assigned_user_id = v_kandidat.user_id;

      -- FK tanpa CASCADE: hapus eksplisit agar tidak memblokir.
      delete from public.promo_redemptions
       where user_id = v_kandidat.user_id;
      delete from public.referral_rewards
       where user_id = v_kandidat.user_id;
      delete from public.referrals
       where referred_user_id = v_kandidat.user_id
          or referrer_user_id = v_kandidat.user_id;
      delete from public.referral_codes
       where user_id = v_kandidat.user_id;

      -- Hasil ujian: hapus eksplisit (FK SET NULL akan
      -- meninggalkan baris yatim), termasuk arsipnya.
      delete from public.exam_attempts
       where user_id = v_kandidat.user_id;
      delete from public.exam_result_archive
       where user_id = v_kandidat.user_id;

      -- Profil: cascade data belajar; transactions.user_id
      -- menjadi NULL (catatan keuangan dipertahankan anonim).
      delete from public.profiles
       where id = v_kandidat.user_id;

      -- Akun login: cascade aktivitas, chat, bookmark, dll;
      -- payment_transactions.user_id menjadi NULL (keuangan
      -- dipertahankan anonim, lihat komentar di atas).
      delete from auth.users
       where id = v_kandidat.user_id;

      v_terhapus := v_terhapus || jsonb_build_object(
        'display_name', v_kandidat.display_name,
        'email', v_kandidat.email,
        'last_seen_at', v_kandidat.last_seen_at
      );
    exception when others then
      -- Satu pengguna gagal tidak menggagalkan yang lain.
      v_gagal := v_gagal + 1;
      raise warning 'Gagal menghapus pengguna tidak aktif %: %',
        v_kandidat.user_id, sqlerrm;
    end;
  end loop;

  perform public.admin_audit_write(
    'pembersihan_user_tidak_aktif', 'inactive_cleanup',
    pg_catalog.jsonb_build_object(
      'deleted_count', pg_catalog.jsonb_array_length(v_terhapus),
      'failed_count', v_gagal,
      'skipped', false, 'months', v_months));

  return jsonb_build_object(
    'deleted_count', jsonb_array_length(v_terhapus),
    'deleted', v_terhapus,
    'failed_count', v_gagal,
    'skipped', false,
    'enabled', true,
    'months', v_months
  );
end;
$function$
;


drop policy if exists "push own insert" on public.push_subscriptions;
drop policy if exists "push own update" on public.push_subscriptions;
revoke insert, update on table public.push_subscriptions from authenticated;
-- select/delete baris sendiri tetap (dipakai status + matikan push);
-- penulisan hanya lewat claim_push_subscription (security definer).
