-- ============================================================
-- Kode bonus Premium (penukaran tanpa pembayaran) — GradeUp
-- Dibuat: 2026-12-12 oleh Divisi Website GradeUp.
-- STATUS: BELUM DITERAPKAN. File ini disiapkan untuk diterapkan
-- parent/user ke database production (Supabase gradeup.web.id,
-- ref vthgikakwfqtmrqoqust) SETELAH PR kode ditinjau.
-- Urutan penerapan: file ini dulu, baru
-- 02-buat-kode-bukugradeup.sql. Idempoten: aman dijalankan ulang.
--
-- KEPUTUSAN DESAIN — tabel terpisah, BUKAN promo_codes:
--   Kode bonus TIDAK dimasukkan ke promo_codes/promo_redemptions
--   karena jalur checkout Duitku (RPC
--   reserve_duitku_transaction_with_promo) membaca promo_codes
--   sebagai diskon dan menolak diskon >= harga. Kode bonus di
--   tabel itu berisiko tertukar fungsi (dipakai sebagai diskon)
--   dan memaksa nilai diskon palsu. Dengan tabel terpisah:
--     - kode bonus secara fisik tidak bisa dipakai sebagai
--       diskon checkout, dan kode diskon tidak bisa ditukar
--       menjadi Premium gratis;
--     - durasi Premium (premium_days) dan riwayat penukaran
--       (snapshot hari + premium_until sebelum/sesudah) tercatat
--       bersih tanpa kolom invoice/diskon yang tidak relevan;
--     - RPC checkout yang sudah berjalan tidak disentuh sama
--       sekali, jadi risiko regresi pembayaran nol.
--   Admin tetap mengelola kode bonus dari halaman admin Promo
--   (tab "Kode Bonus Premium").
--
-- KEAMANAN:
--   - Siswa TIDAK bisa membaca daftar kode bonus (RLS hanya
--     admin) sehingga kode tidak bisa dienumerasi dari client.
--   - Siswa tidak bisa insert penukaran langsung; satu-satunya
--     jalur adalah RPC redeem_premium_bonus_code (SECURITY
--     DEFINER, search_path kosong, hanya authenticated).
--   - Anti-race: advisory lock per kode + baris kode dan profil
--     dikunci FOR UPDATE dalam satu transaksi, sehingga kuota
--     total dan batas per akun tidak bisa dilewati penukaran
--     bersamaan (pola sama dengan reserve_duitku... dan promo
--     100 pendaftar pertama).
--   - Perpanjangan Premium mengikuti pola pembayaran Duitku:
--     GREATEST(premium_until, now()) + durasi, jadi Premium yang
--     masih aktif bertambah, bukan tertimpa.
--   - Setiap penukaran tercatat di premium_bonus_redemptions
--     dan audit log admin (admin_audit_write).
-- ============================================================

-- 1. Tabel kode bonus ----------------------------------------
create table if not exists public.premium_bonus_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  description text,
  premium_days integer not null,
  max_uses integer,
  max_uses_per_user integer not null default 1,
  assigned_user_id uuid references public.profiles (id),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint premium_bonus_codes_code_format check (
    code = upper(btrim(code))
    and length(code) between 3 and 40
    and code ~ '^[A-Z0-9][A-Z0-9_-]*$'
  ),
  constraint premium_bonus_codes_days_check check (
    premium_days between 1 and 3650
  ),
  constraint premium_bonus_codes_max_uses_check check (
    max_uses is null or max_uses >= 1
  ),
  constraint premium_bonus_codes_max_per_user_check check (
    max_uses_per_user >= 1
  ),
  constraint premium_bonus_codes_period_check check (
    starts_at is null or ends_at is null or ends_at > starts_at
  )
);

-- Kode unik tanpa peduli huruf besar/kecil (sama seperti
-- promo_codes_code_unique).
create unique index if not exists premium_bonus_codes_code_unique
  on public.premium_bonus_codes (upper(code));

create index if not exists idx_fk_premium_bonus_codes_assigned_user_id
  on public.premium_bonus_codes (assigned_user_id);

-- 2. Tabel riwayat penukaran ---------------------------------
-- FK tanpa CASCADE: kode bonus yang sudah pernah ditukar tidak
-- bisa dihapus permanen (riwayat utuh), cukup dinonaktifkan.
create table if not exists public.premium_bonus_redemptions (
  id uuid primary key default gen_random_uuid(),
  bonus_code_id uuid not null
    references public.premium_bonus_codes (id),
  user_id uuid not null references public.profiles (id),
  premium_days integer not null,
  premium_until_before timestamptz,
  premium_until_after timestamptz not null,
  created_at timestamptz not null default now(),
  constraint premium_bonus_redemptions_days_check check (
    premium_days between 1 and 3650
  )
);

create index if not exists idx_fk_premium_bonus_redemptions_code_id
  on public.premium_bonus_redemptions (bonus_code_id);

create index if not exists premium_bonus_redemptions_user_idx
  on public.premium_bonus_redemptions (user_id);

-- 3. RLS ------------------------------------------------------
alter table public.premium_bonus_codes enable row level security;
alter table public.premium_bonus_redemptions enable row level security;

drop policy if exists admin_manage_premium_bonus_codes
  on public.premium_bonus_codes;
create policy admin_manage_premium_bonus_codes
  on public.premium_bonus_codes
  for all
  to authenticated
  using (public.is_gradeup_admin())
  with check (public.is_gradeup_admin());

drop policy if exists admin_manage_premium_bonus_redemptions
  on public.premium_bonus_redemptions;
create policy admin_manage_premium_bonus_redemptions
  on public.premium_bonus_redemptions
  for all
  to authenticated
  using (public.is_gradeup_admin())
  with check (public.is_gradeup_admin());

-- Siswa hanya boleh membaca riwayat penukarannya sendiri.
drop policy if exists users_read_own_bonus_redemptions
  on public.premium_bonus_redemptions;
create policy users_read_own_bonus_redemptions
  on public.premium_bonus_redemptions
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- 4. RPC penukaran -------------------------------------------
-- Mengembalikan jsonb untuk semua hasil bisnis (sukses/gagal)
-- dengan pesan Bahasa Indonesia yang siap ditampilkan ke siswa.
create or replace function public.redeem_premium_bonus_code(
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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

  v_code := nullif(
    pg_catalog.upper(pg_catalog.btrim(coalesce(p_code, ''))),
    ''
  );

  if v_code is null or length(v_code) > 40 then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_code',
      'message', 'Kode bonus tidak valid. Periksa kembali kodenya, lalu coba lagi.'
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
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'not_found',
      'message', 'Kode bonus tidak ditemukan. Periksa kembali kodenya, lalu coba lagi.'
    );
  end if;

  if v_bonus.is_active is not true then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'inactive',
      'message', 'Kode bonus ini sedang tidak aktif. Hubungi admin GradeUp bila Anda merasa ini keliru.'
    );
  end if;

  if v_bonus.starts_at is not null and v_bonus.starts_at > v_now then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'not_started',
      'message', 'Kode bonus ini belum mulai berlaku. Silakan coba lagi nanti.'
    );
  end if;

  if v_bonus.ends_at is not null and v_bonus.ends_at <= v_now then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'expired',
      'message', 'Kode bonus ini sudah kedaluwarsa dan tidak dapat ditukar lagi.'
    );
  end if;

  if v_bonus.assigned_user_id is not null
     and v_bonus.assigned_user_id <> v_user_id then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'not_assigned',
      'message', 'Kode bonus ini khusus untuk akun lain dan tidak dapat ditukar pada akun ini.'
    );
  end if;

  if v_bonus.premium_days is null
     or v_bonus.premium_days < 1
     or v_bonus.premium_days > 3650 then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'invalid_configuration',
      'message', 'Kode bonus ini belum diatur dengan benar. Hubungi admin GradeUp.'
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
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'profile_not_found',
      'message', 'Profil akun tidak ditemukan. Silakan login kembali, lalu coba lagi.'
    );
  end if;

  -- Kuota total.
  select count(*)
    into v_total_uses
    from public.premium_bonus_redemptions
   where bonus_code_id = v_bonus.id;

  if v_bonus.max_uses is not null
     and v_total_uses >= v_bonus.max_uses then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'quota_exhausted',
      'message', 'Kuota kode bonus ini sudah habis. Terima kasih atas antusiasmenya!'
    );
  end if;

  -- Batas per akun (untuk kode buku: 1x per akun).
  select count(*)
    into v_user_uses
    from public.premium_bonus_redemptions
   where bonus_code_id = v_bonus.id
     and user_id = v_user_id;

  if v_user_uses >= v_bonus.max_uses_per_user then
    return pg_catalog.jsonb_build_object(
      'success', false,
      'reason', 'already_redeemed',
      'message', 'Kode bonus ini sudah pernah ditukar pada akun ini dan tidak dapat ditukar lagi.'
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
    v_bonus.code,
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
$$;

-- 5. Hak akses RPC: hanya pengguna login ----------------------
revoke all on function public.redeem_premium_bonus_code(text)
  from public;
revoke all on function public.redeem_premium_bonus_code(text)
  from anon;
grant execute on function public.redeem_premium_bonus_code(text)
  to authenticated;

comment on table public.premium_bonus_codes is
  'Kode bonus Premium tanpa pembayaran (mis. bonus pembeli buku Lynk.id). Terpisah dari promo_codes diskon checkout.';
comment on table public.premium_bonus_redemptions is
  'Riwayat penukaran kode bonus Premium: snapshot durasi dan premium_until sebelum/sesudah.';
comment on function public.redeem_premium_bonus_code(text) is
  'Tukar kode bonus Premium untuk pengguna login: validasi aktif/masa berlaku/kuota/batas per akun secara atomik, lalu perpanjang profiles.premium_until.';
