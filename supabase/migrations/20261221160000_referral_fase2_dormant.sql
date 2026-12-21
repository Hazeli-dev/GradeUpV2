-- ============================================================
-- Referral fase 2 GradeUp — DORMANT saat migrasi diterapkan
-- Keputusan user 2026-12-21:
--   * Pengumuman/peluncuran menunggu kuota promo 100 habis.
--   * Pendaftar baru lewat referral: Premium gratis 14 hari.
--   * Pengundang: Premium 7 hari sesudah teman yang diajak
--     mengisi jenjang/kelas DAN menyelesaikan paket pertamanya.
--   * Tidak ada syarat pembayaran.
--
-- KEAMANAN / ANTI-ABUSE
--   * Konfigurasi bawaan enabled=false, started_at=null.
--     Migrasi ini tidak memberi Premium dan tidak menampilkan
--     pengumuman apa pun.
--   * Hanya referral yang tercatat saat pendaftaran akun baru
--     sesudah fase 2 diaktifkan yang ditandai campaign='phase2'.
--     Referral lama tetap 'legacy' dan tidak berlaku surut.
--   * apply_referral_code() pada akun lama tidak menghasilkan
--     hadiah fase 2: profil harus baru (maks. 15 menit) dan
--     dibuat sesudah started_at.
--   * Satu akun terundang hanya bisa punya satu referral
--     (unique referred_user_id yang sudah ada), referral diri
--     sendiri ditolak constraint yang sudah ada, dan satu
--     referral hanya bisa menghasilkan satu reward pengundang
--     (unique referral_rewards.referral_id yang sudah ada).
--   * Bila pendaftar yang sama juga menerima promo 100,
--     hadiah 14 hari tidak ditumpuk di atas 30 hari promo 100.
--     Peluncuran normal juga dijaga RPC admin: fase 2 tidak
--     bisa diaktifkan sebelum klaim promo 100 mencapai kuota,
--     kecuali admin memakai p_force=true secara sadar.
--   * Kegagalan mekanisme dibungkus exception handler agar
--     pendaftaran, penyimpanan kelas, dan penyelesaian ujian
--     tidak gagal gara-gara referral.
--
-- HEMAT DATABASE
--   Memakai tabel referrals/referral_rewards yang sudah ada;
--   hanya menambah kolom penanda kecil, tanpa tabel riwayat,
--   tanpa heartbeat/polling, dan tanpa index baru (unique
--   referred_user_id + index user ujian yang ada sudah cukup).
--
-- Idempoten: aman dijalankan ulang; seed tidak menimpa
-- konfigurasi yang sudah diubah admin.
-- ============================================================

-- 1. Konfigurasi dormant ------------------------------------
insert into public.system_settings (key, value, description)
values (
  'referral_phase2',
  jsonb_build_object(
    'enabled', false,
    'invited_days', 14,
    'referrer_days', 7,
    'started_at', null
  ),
  'Referral fase 2: enabled, invited_days, referrer_days, started_at. Dormant sampai kuota promo 100 habis dan user memerintahkan peluncuran.'
)
on conflict (key) do nothing;

-- 2. Penanda kampanye pada referral yang sudah ada ----------
alter table public.referrals
  add column if not exists campaign text not null default 'legacy',
  add column if not exists invited_reward_days integer,
  add column if not exists referrer_reward_days integer,
  add column if not exists invited_granted_at timestamptz,
  add column if not exists invited_premium_until timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'referrals_campaign_check'
      and conrelid = 'public.referrals'::regclass
  ) then
    alter table public.referrals
      add constraint referrals_campaign_check
      check (campaign in ('legacy', 'phase2'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'referrals_phase2_days_check'
      and conrelid = 'public.referrals'::regclass
  ) then
    alter table public.referrals
      add constraint referrals_phase2_days_check
      check (
        (invited_reward_days is null or invited_reward_days > 0)
        and (referrer_reward_days is null or referrer_reward_days > 0)
      );
  end if;
end;
$$;

-- 3. Baca konfigurasi tervalidasi (internal) -----------------
create or replace function public.referral_phase2_config()
returns table (
  enabled boolean,
  invited_days integer,
  referrer_days integer,
  started_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((s.value ->> 'enabled')::boolean, false),
    least(365, greatest(1,
      case
        when (s.value ->> 'invited_days') ~ '^[0-9]+$'
          then (s.value ->> 'invited_days')::integer
        else 14
      end)),
    least(365, greatest(1,
      case
        when (s.value ->> 'referrer_days') ~ '^[0-9]+$'
          then (s.value ->> 'referrer_days')::integer
        else 7
      end)),
    case
      when (s.value ->> 'started_at') ~ '^\d{4}-\d{2}-\d{2}'
        then (s.value ->> 'started_at')::timestamptz
      else null
    end
  from (select 1) as satu
  left join public.system_settings s
    on s.key = 'referral_phase2';
$$;

revoke all on function public.referral_phase2_config()
  from public, anon, authenticated;

-- 4. Status publik untuk gerbang tampilan --------------------
-- Hanya konfigurasi non-sensitif. Frontend memakai ini agar
-- teks fase 2 hanya tampil sesudah benar-benar diaktifkan.
create or replace function public.get_referral_phase2_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'enabled', c.enabled and c.started_at is not null,
    'invited_days', c.invited_days,
    'referrer_days', c.referrer_days,
    'started_at', c.started_at
  )
  from public.referral_phase2_config() c;
$$;

revoke all on function public.get_referral_phase2_status() from public;
grant execute on function public.get_referral_phase2_status()
  to anon, authenticated;

-- 5. Aktif/nonaktifkan oleh admin ----------------------------
-- Peluncuran normal menolak selama kuota promo 100 belum
-- habis. p_force hanya untuk keputusan sadar user/admin bila
-- urutan peluncuran diubah; jangan dipakai sebagai jalan pintas.
create or replace function public.set_referral_phase2_enabled(
  p_enabled boolean,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first100_enabled boolean;
  v_first100_quota integer;
  v_first100_claims integer;
  v_invited_days integer;
  v_referrer_days integer;
  v_value jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang dapat mengubah referral fase 2';
  end if;

  if coalesce(p_enabled, false) and not coalesce(p_force, false) then
    select c.enabled, c.quota
      into v_first100_enabled, v_first100_quota
      from public.first100_promo_config() c;

    select count(*) into v_first100_claims
      from public.first100_promo_claims;

    if coalesce(v_first100_enabled, false)
       and v_first100_claims < coalesce(v_first100_quota, 100) then
      raise exception
        'Referral fase 2 belum dapat diluncurkan: kuota promo 100 pendaftar pertama belum habis (%/%)',
        v_first100_claims, coalesce(v_first100_quota, 100);
    end if;
  end if;

  select c.invited_days, c.referrer_days
    into v_invited_days, v_referrer_days
    from public.referral_phase2_config() c;

  insert into public.system_settings (key, value, description)
  values (
    'referral_phase2',
    jsonb_build_object(
      'enabled', coalesce(p_enabled, false),
      'invited_days', v_invited_days,
      'referrer_days', v_referrer_days,
      'started_at', case
        when coalesce(p_enabled, false)
          then to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        else null
      end
    ),
    'Referral fase 2: enabled, invited_days, referrer_days, started_at. Dormant sampai kuota promo 100 habis dan user memerintahkan peluncuran.'
  )
  on conflict (key) do update
    set value = jsonb_build_object(
          'enabled', coalesce(p_enabled, false),
          'invited_days', v_invited_days,
          'referrer_days', v_referrer_days,
          'started_at', case
            when coalesce(p_enabled, false)
              then to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
            else public.system_settings.value -> 'started_at'
          end
        ),
        updated_at = now()
  returning value into v_value;

  perform public.admin_audit_write(
    case when coalesce(p_enabled, false)
      then 'referral_fase2_diaktifkan'
      else 'referral_fase2_dinonaktifkan'
    end,
    'referral_phase2',
    jsonb_build_object('config', v_value, 'force', coalesce(p_force, false))
  );

  return public.get_referral_phase2_status();
end;
$$;

revoke all on function public.set_referral_phase2_enabled(boolean, boolean)
  from public, anon;
grant execute on function public.set_referral_phase2_enabled(boolean, boolean)
  to authenticated;

-- 6. Hadiah pendaftar terundang saat referral tercatat -------
create or replace function public.referral_phase2_grant_invited()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_invited_days integer;
  v_referrer_days integer;
  v_started_at timestamptz;
  v_referred_created_at timestamptz;
  v_referred_role text;
  v_referrer_role text;
  v_current_premium_until timestamptz;
  v_premium_until timestamptz;
  v_has_first100 boolean;
begin
  begin
    select c.enabled, c.invited_days, c.referrer_days, c.started_at
      into v_enabled, v_invited_days, v_referrer_days, v_started_at
      from public.referral_phase2_config() c;

    if not coalesce(v_enabled, false)
       or v_started_at is null
       or new.created_at < v_started_at
       or new.referrer_user_id is null
       or new.referred_user_id is null
       or new.referrer_user_id = new.referred_user_id then
      return new;
    end if;

    select p.created_at, lower(coalesce(p.role, '')), p.premium_until
      into v_referred_created_at, v_referred_role, v_current_premium_until
      from public.profiles p
     where p.id = new.referred_user_id
     for update;

    select lower(coalesce(p.role, ''))
      into v_referrer_role
      from public.profiles p
     where p.id = new.referrer_user_id;

    -- Hanya pendaftaran baru sesudah peluncuran. Batas 15 menit
    -- membedakan referral saat signup dari apply kode belakangan
    -- pada akun lama.
    if v_referred_role <> 'student'
       or v_referrer_role <> 'student'
       or v_referred_created_at is null
       or v_referred_created_at < v_started_at
       or new.created_at > v_referred_created_at + interval '15 minutes' then
      return new;
    end if;

    select exists (
      select 1
        from public.first100_promo_claims k
       where k.user_id = new.referred_user_id
    ) into v_has_first100;

    if v_has_first100 then
      -- Sudah menerima 30 hari promo 100; jangan ditumpuk.
      -- Referral tetap ditandai fase 2 agar pengundang dapat
      -- memenuhi syarat lewat aktivitas temannya.
      update public.referrals
         set campaign = 'phase2',
             invited_reward_days = v_invited_days,
             referrer_reward_days = v_referrer_days
       where id = new.id;
      return new;
    end if;

    v_premium_until :=
      greatest(coalesce(v_current_premium_until, now()), now())
      + make_interval(days => v_invited_days);

    update public.profiles
       set is_premium = true,
           plan = 'Premium',
           premium_until = v_premium_until
     where id = new.referred_user_id;

    update public.referrals
       set campaign = 'phase2',
           invited_reward_days = v_invited_days,
           referrer_reward_days = v_referrer_days,
           invited_granted_at = now(),
           invited_premium_until = v_premium_until
     where id = new.id;

    perform public.admin_audit_write(
      'referral_fase2_pendaftar',
      new.referred_user_id::text,
      jsonb_build_object(
        'referral_id', new.id,
        'referrer_user_id', new.referrer_user_id,
        'days', v_invited_days,
        'premium_until', v_premium_until
      )
    );
  exception when others then
    raise warning 'Referral fase 2 (pendaftar) gagal untuk %: %',
      new.id, sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function public.referral_phase2_grant_invited()
  from public, anon, authenticated;

drop trigger if exists trg_referral_phase2_grant_invited
  on public.referrals;
create trigger trg_referral_phase2_grant_invited
  after insert on public.referrals
  for each row
  execute function public.referral_phase2_grant_invited();

-- 7. Kualifikasi + hadiah pengundang -------------------------
-- Dipanggil saat kelas disimpan dan saat paket selesai, jadi
-- urutan mana pun (kelas dulu atau paket dulu) tetap lolos.
-- Referral yang sudah ditandai phase2 tetap dihormati walau
-- pendaftaran baru fase 2 kemudian dinonaktifkan.
create or replace function public.referral_phase2_try_qualify(
  p_referred_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_referral_id uuid;
  v_referrer_user_id uuid;
  v_referral_created_at timestamptz;
  v_referrer_days integer;
  v_reward_id uuid;
  v_current_premium_until timestamptz;
  v_premium_until timestamptz;
begin
  if p_referred_user_id is null then
    return false;
  end if;

  select r.id,
         r.referrer_user_id,
         r.created_at,
         coalesce(r.referrer_reward_days, c.referrer_days)
    into v_referral_id,
         v_referrer_user_id,
         v_referral_created_at,
         v_referrer_days
    from public.referrals r
    cross join public.referral_phase2_config() c
   where r.referred_user_id = p_referred_user_id
     and r.campaign = 'phase2'
     and r.status = 'pending'
   for update of r;

  if v_referral_id is null or v_referrer_user_id is null then
    return false;
  end if;

  -- Syarat 1: jenjang dan kelas benar-benar terisi.
  if not exists (
    select 1
      from public.profiles p
     where p.id = p_referred_user_id
       and lower(coalesce(p.role, '')) = 'student'
       and (
         (p.education_level = 'SD' and p.grade between 1 and 6)
         or (p.education_level = 'SMP' and p.grade between 7 and 9)
         or (p.education_level in ('SMA', 'SMK')
             and p.grade between 10 and 12)
       )
  ) then
    return false;
  end if;

  -- Syarat 2: paket pertama selesai sesudah referral tercatat.
  -- Tanpa syarat skor dan tanpa syarat pembayaran.
  if not exists (
    select 1
      from public.exam_attempts a
     where a.user_id = p_referred_user_id
       and a.exam_id is not null
       and a.status = 'completed'
       and coalesce(a.total_questions, 0) > 0
       and a.created_at >= v_referral_created_at
  ) then
    return false;
  end if;

  select p.premium_until
    into v_current_premium_until
    from public.profiles p
   where p.id = v_referrer_user_id
     and lower(coalesce(p.role, '')) = 'student'
   for update;

  if not found then
    return false;
  end if;

  insert into public.referral_rewards (
    referral_id,
    user_id,
    reward_type,
    reward_days,
    status,
    issued_at
  )
  values (
    v_referral_id,
    v_referrer_user_id,
    'premium_days',
    v_referrer_days,
    'issued',
    now()
  )
  on conflict (referral_id) do nothing
  returning id into v_reward_id;

  if v_reward_id is null then
    -- Reward sudah pernah dibuat; jangan beri dua kali.
    update public.referrals
       set status = 'rewarded',
           qualified_at = coalesce(qualified_at, now())
     where id = v_referral_id;
    return false;
  end if;

  v_premium_until :=
    greatest(coalesce(v_current_premium_until, now()), now())
    + make_interval(days => v_referrer_days);

  update public.profiles
     set is_premium = true,
         plan = 'Premium',
         premium_until = v_premium_until
   where id = v_referrer_user_id;

  update public.referrals
     set status = 'rewarded',
         qualified_at = now()
   where id = v_referral_id;

  perform public.admin_audit_write(
    'referral_fase2_pengundang',
    v_referrer_user_id::text,
    jsonb_build_object(
      'referral_id', v_referral_id,
      'referred_user_id', p_referred_user_id,
      'days', v_referrer_days,
      'premium_until', v_premium_until
    )
  );

  return true;
end;
$$;

revoke all on function public.referral_phase2_try_qualify(uuid)
  from public, anon, authenticated;

create or replace function public.referral_phase2_on_profile_class()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.referral_phase2_try_qualify(new.id);
  exception when others then
    raise warning 'Referral fase 2 (kelas) gagal untuk %: %',
      new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.referral_phase2_on_profile_class()
  from public, anon, authenticated;

drop trigger if exists trg_referral_phase2_on_profile_class
  on public.profiles;
create trigger trg_referral_phase2_on_profile_class
  after update of education_level, grade on public.profiles
  for each row
  when (
    new.education_level is not null
    and new.grade is not null
    and (
      old.education_level is distinct from new.education_level
      or old.grade is distinct from new.grade
    )
  )
  execute function public.referral_phase2_on_profile_class();

create or replace function public.referral_phase2_on_exam_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.referral_phase2_try_qualify(new.user_id);
  exception when others then
    raise warning 'Referral fase 2 (paket) gagal untuk %: %',
      new.user_id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.referral_phase2_on_exam_completed()
  from public, anon, authenticated;

drop trigger if exists trg_referral_phase2_on_exam_completed
  on public.exam_attempts;
create trigger trg_referral_phase2_on_exam_completed
  after insert or update of status, exam_id, total_questions
  on public.exam_attempts
  for each row
  when (
    new.user_id is not null
    and new.exam_id is not null
    and new.status = 'completed'
    and coalesce(new.total_questions, 0) > 0
  )
  execute function public.referral_phase2_on_exam_completed();
