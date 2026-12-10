-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/promo-100-pertama/promo-100-pertama.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Promo otomatis 100 pendaftar pertama — GradeUp
-- Keputusan user Golfly (2026-12-09): 100 user pertama yang
-- mendaftar diaktifkan Premium gratis 1 bulan, otomatis saat
-- daftar (bukan klaim kupon). Pengecualian promosi Premium
-- gratis yang diotorisasi user sejak 2026-12-05.
--
-- CARA KERJA
--   Konfigurasi: system_settings key 'first100_promo'
--     {enabled, quota, days, started_at}
--   Seed di bawah membuat promo LANGSUNG AKTIF begitu SQL ini
--   diterapkan (started_at = waktu penerapan). Siswa yang
--   sudah terdaftar sebelumnya (4 siswa + 1 admin saat SQL
--   ditulis) TIDAK menghabiskan kuota: hanya profil siswa
--   yang dibuat pada/setelah started_at yang bisa menerima.
--   Admin mengubah enabled/quota/days dari panel Promo admin
--   (RPC set_first100_promo_config). Mengubah days hanya
--   berlaku untuk pemberian berikutnya; menurunkan quota di
--   bawah jumlah klaim menghentikan pemberian baru tanpa
--   mencabut yang sudah diberikan.
--
-- PEMBERIAN (trigger AFTER INSERT public.profiles)
--   Profil dibuat trigger on_auth_user_created saat signup
--   (handle_new_user, role 'student', plan 'Free'). Trigger
--   promo berjalan sesudahnya untuk profil siswa baru:
--     enabled + created_at >= started_at + belum pernah klaim
--     + jumlah klaim < quota
--     -> is_premium=true, plan='Premium',
--        premium_until = GREATEST(premium_until, now()) + days,
--        klaim dicatat di first100_promo_claims,
--        tercatat di admin_audit_log (aktor 'sistem').
--   Admin tidak pernah menerima (role harus 'student').
--   Anti-race: pg_advisory_xact_lock menserialkan pemberian,
--   sehingga pendaftar ke-100 dan ke-101 yang bersamaan tidak
--   bisa dua-duanya lolos; primary key user_id juga mencegah
--   klaim ganda. Kegagalan promo dibungkus exception handler:
--   pendaftaran TIDAK PERNAH gagal gara-gara promo.
--
-- KEAMANAN
--   first100_promo_claims: RLS aktif; siswa hanya membaca
--   klaim sendiri, admin membaca semua; tidak ada tulis dari
--   API (hanya trigger SECURITY DEFINER).
--   RPC status/konfigurasi: admin-only (cek is_gradeup_admin
--   di dalam fungsi), SECURITY DEFINER, search_path='',
--   REVOKE public/anon, GRANT authenticated saja.
--   Perubahan konfigurasi tercatat audit lewat trigger
--   system_settings yang sudah ada (trg_admin_audit_system_settings).
--   Kode promo GRADE01 dan alur checkout/referral tidak disentuh.
--
-- Idempoten: aman dijalankan ulang; seed tidak menimpa
-- konfigurasi yang sudah diubah admin (started_at awet).
-- ============================================================

-- 1. Konfigurasi bawaan: AKTIF sejak SQL diterapkan ---------
insert into public.system_settings (key, value, description)
values (
  'first100_promo',
  jsonb_build_object(
    'enabled', true,
    'quota', 100,
    'days', 30,
    'started_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  ),
  'Promo otomatis pendaftar pertama: enabled, quota, days, started_at. Diatur dari panel Promo admin.'
)
on conflict (key) do nothing;

-- 2. Tabel klaim (kecil: maks sejumlah quota baris) ----------
create table if not exists public.first100_promo_claims (
  user_id uuid primary key,
  claimed_at timestamptz not null default now(),
  premium_until timestamptz not null
);

alter table public.first100_promo_claims enable row level security;

revoke all on table public.first100_promo_claims from public;
revoke all on table public.first100_promo_claims from anon;
revoke insert, update, delete on table public.first100_promo_claims from authenticated;
grant select on table public.first100_promo_claims to authenticated;

drop policy if exists "Students read own first100 claim" on public.first100_promo_claims;
create policy "Students read own first100 claim"
  on public.first100_promo_claims
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admin reads first100 claims" on public.first100_promo_claims;
create policy "Admin reads first100 claims"
  on public.first100_promo_claims
  for select
  to authenticated
  using (public.is_gradeup_admin());

-- 3. Baca konfigurasi tervalidasi (internal) -----------------
create or replace function public.first100_promo_config()
returns table (
  enabled boolean,
  quota integer,
  days integer,
  started_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((s.value ->> 'enabled')::boolean, false),
    least(10000, greatest(1,
      case
        when (s.value ->> 'quota') ~ '^[0-9]+$'
          then (s.value ->> 'quota')::integer
        else 100
      end)),
    least(365, greatest(1,
      case
        when (s.value ->> 'days') ~ '^[0-9]+$'
          then (s.value ->> 'days')::integer
        else 30
      end)),
    case
      when (s.value ->> 'started_at') ~ '^\d{4}-\d{2}-\d{2}'
        then (s.value ->> 'started_at')::timestamptz
      else null
    end
  from (select 1) as satu
  left join public.system_settings s
    on s.key = 'first100_promo';
$$;

-- 4. Pemberian otomatis saat profil siswa baru dibuat ---------
create or replace function public.first100_promo_grant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_quota integer;
  v_days integer;
  v_started_at timestamptz;
  v_claimed integer;
  v_premium_until timestamptz;
begin
  -- Hanya siswa; admin tidak pernah menerima promo ini.
  if lower(coalesce(new.role, '')) <> 'student' then
    return new;
  end if;

  begin
    -- Serialkan pemberian: pendaftar bersamaan antre di sini,
    -- sehingga hitungan kuota tidak bisa dilewati dua orang
    -- sekaligus. Kunci lepas otomatis di akhir transaksi.
    perform pg_advisory_xact_lock(hashtext('gradeup_first100_promo'));

    select c.enabled, c.quota, c.days, c.started_at
      into v_enabled, v_quota, v_days, v_started_at
      from public.first100_promo_config() c;

    -- Promo mati / belum dimulai: siswa lama (profil dibuat
    -- sebelum started_at) tidak menghabiskan kuota.
    if not coalesce(v_enabled, false)
       or v_started_at is null
       or coalesce(new.created_at, now()) < v_started_at then
      return new;
    end if;

    -- Satu akun hanya sekali.
    if exists (
      select 1 from public.first100_promo_claims k
      where k.user_id = new.id
    ) then
      return new;
    end if;

    select count(*) into v_claimed
      from public.first100_promo_claims;

    if v_claimed >= v_quota then
      return new;
    end if;

    v_premium_until :=
      greatest(coalesce(new.premium_until, now()), now())
      + make_interval(days => v_days);

    insert into public.first100_promo_claims
      (user_id, claimed_at, premium_until)
    values (new.id, now(), v_premium_until);

    update public.profiles
       set is_premium = true,
           plan = 'Premium',
           premium_until = v_premium_until
     where id = new.id;

    perform public.admin_audit_write(
      'promo_100_pertama',
      coalesce(new.email, new.id::text),
      jsonb_build_object(
        'user_id', new.id,
        'days', v_days,
        'premium_until', v_premium_until,
        'claim_number', v_claimed + 1,
        'quota', v_quota
      )
    );
  exception when others then
    -- Promo gagal tidak boleh menggagalkan pendaftaran.
    raise warning 'Promo 100 pendaftar pertama gagal untuk %: %',
      new.id, sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists trg_first100_promo_grant on public.profiles;
create trigger trg_first100_promo_grant
  after insert on public.profiles
  for each row
  execute function public.first100_promo_grant();

-- 5. RPC status untuk panel admin ----------------------------
create or replace function public.get_first100_promo_status(
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_quota integer;
  v_days integer;
  v_started_at timestamptz;
  v_claimed integer;
  v_recipients jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat promo 100 pendaftar pertama.';
  end if;

  select c.enabled, c.quota, c.days, c.started_at
    into v_enabled, v_quota, v_days, v_started_at
    from public.first100_promo_config() c;

  select count(*) into v_claimed
    from public.first100_promo_claims;

  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', r.user_id,
           'display_name', r.display_name,
           'email', r.email,
           'claimed_at', r.claimed_at,
           'premium_until', r.premium_until
         ) order by r.claimed_at desc), '[]'::jsonb)
    into v_recipients
  from (
    select
      k.user_id,
      coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.name), ''), p.email, '(tanpa nama)') as display_name,
      p.email,
      k.claimed_at,
      k.premium_until
    from public.first100_promo_claims k
    left join public.profiles p on p.id = k.user_id
    order by k.claimed_at desc
    limit least(100, greatest(1, coalesce(p_limit, 20)))
    offset greatest(0, coalesce(p_offset, 0))
  ) r;

  return jsonb_build_object(
    'enabled', coalesce(v_enabled, false),
    'quota', v_quota,
    'days', v_days,
    'started_at', v_started_at,
    'claimed', v_claimed,
    'remaining', greatest(0, v_quota - v_claimed),
    'recipients', v_recipients,
    'total_recipients', v_claimed
  );
end;
$$;

-- 6. RPC ubah konfigurasi untuk panel admin ------------------
create or replace function public.set_first100_promo_config(
  p_enabled boolean,
  p_quota integer,
  p_days integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_started_at timestamptz;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh mengubah promo 100 pendaftar pertama.';
  end if;

  if p_quota is null or p_quota < 1 or p_quota > 10000 then
    raise exception 'Kuota harus antara 1 dan 10000.';
  end if;

  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'Durasi harus antara 1 dan 365 hari.';
  end if;

  -- started_at dipertahankan: mengubah konfigurasi tidak
  -- mengulang hitungan dari nol dan tidak membuat siswa lama
  -- tiba-tiba ikut promo.
  select c.started_at into v_started_at
    from public.first100_promo_config() c;

  insert into public.system_settings (key, value, description)
  values (
    'first100_promo',
    jsonb_build_object(
      'enabled', coalesce(p_enabled, false),
      'quota', p_quota,
      'days', p_days,
      'started_at', to_char(
        coalesce(v_started_at, now()) at time zone 'utc',
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      )
    ),
    'Promo otomatis pendaftar pertama: enabled, quota, days, started_at. Diatur dari panel Promo admin.'
  )
  on conflict (key) do update
    set value = excluded.value,
        description = excluded.description;

  -- Perubahan tercatat audit lewat trigger system_settings
  -- yang sudah ada (trg_admin_audit_system_settings).

  return public.get_first100_promo_status(20, 0);
end;
$$;

-- 7. Hak akses: internal tertutup, RPC admin saja ------------
revoke all on function public.first100_promo_config() from public;
revoke all on function public.first100_promo_config() from anon, authenticated;
revoke all on function public.first100_promo_grant() from public;
revoke all on function public.first100_promo_grant() from anon, authenticated;

revoke all on function public.get_first100_promo_status(integer, integer) from public;
revoke all on function public.get_first100_promo_status(integer, integer) from anon;
grant execute on function public.get_first100_promo_status(integer, integer) to authenticated;

revoke all on function public.set_first100_promo_config(boolean, integer, integer) from public;
revoke all on function public.set_first100_promo_config(boolean, integer, integer) from anon;
grant execute on function public.set_first100_promo_config(boolean, integer, integer) to authenticated;
