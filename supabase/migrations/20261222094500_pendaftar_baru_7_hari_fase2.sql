-- Pendaftar baru Premium gratis 7 hari selama referral fase 2
-- (keputusan user 22 Des 2026): tanpa referral 7 hari, lewat
-- referral total 14 hari (tidak ditumpuk 7+14), pengundang
-- tetap 7 hari sesudah temannya mengisi kelas dan menyelesaikan
-- paket pertamanya. Berlaku untuk pendaftaran sejak fase 2 aktif
-- (22 Des 2026 09.28 WIB) sampai 21 Jan 2027 23.59 WIB.

-- 1. Konfigurasi: tambah signup_days dan ends_at.
update public.system_settings
   set value = value || jsonb_build_object(
         'signup_days', 7,
         'ends_at', '2027-01-21T16:59:59Z'
       ),
       updated_at = now()
 where key = 'referral_phase2';

-- 2. Tabel klaim 7 hari (satu akun sekali, hemat database).
create table if not exists public.phase2_signup_claims (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  premium_until timestamptz not null,
  days integer not null default 7
);
alter table public.phase2_signup_claims enable row level security;
revoke all on public.phase2_signup_claims from anon, authenticated;

create or replace function public.referral_phase2_signup_config()
returns table(signup_days integer, ends_at timestamptz)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    least(365, greatest(1,
      case
        when (s.value ->> 'signup_days') ~ '^[0-9]+$'
          then (s.value ->> 'signup_days')::integer
        else 7
      end)),
    case
      when (s.value ->> 'ends_at') ~ '^\d{4}-\d{2}-\d{2}'
        then (s.value ->> 'ends_at')::timestamptz
      else null
    end
  from (select 1) as satu
  left join public.system_settings s
    on s.key = 'referral_phase2';
$function$;

-- 3. Pemberian 7 hari saat profil siswa baru dibuat.
-- Nama trigger sesudah trg_first100_promo_grant agar pendaftar
-- ke-100 (30 hari) tidak ikut menerima 7 hari ini.
create or replace function public.phase2_signup_grant()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_enabled boolean;
  v_started_at timestamptz;
  v_signup_days integer;
  v_ends_at timestamptz;
  v_premium_until timestamptz;
begin
  if lower(coalesce(new.role, '')) <> 'student' then
    return new;
  end if;

  begin
    select c.enabled, c.started_at
      into v_enabled, v_started_at
      from public.referral_phase2_config() c;
    select s.signup_days, s.ends_at
      into v_signup_days, v_ends_at
      from public.referral_phase2_signup_config() s;

    if not coalesce(v_enabled, false)
       or v_started_at is null
       or coalesce(new.created_at, now()) < v_started_at
       or (v_ends_at is not null
           and coalesce(new.created_at, now()) > v_ends_at) then
      return new;
    end if;

    if exists (
      select 1 from public.first100_promo_claims k
       where k.user_id = new.id
    ) or exists (
      select 1 from public.phase2_signup_claims k
       where k.user_id = new.id
    ) then
      return new;
    end if;

    v_premium_until :=
      greatest(coalesce(new.premium_until, now()), now())
      + make_interval(days => v_signup_days);

    insert into public.phase2_signup_claims
      (user_id, claimed_at, premium_until, days)
    values (new.id, now(), v_premium_until, v_signup_days);

    update public.profiles
       set is_premium = true,
           plan = 'Premium',
           premium_until = v_premium_until
     where id = new.id;

    perform public.admin_audit_write(
      'fase2_pendaftar_baru_7_hari',
      coalesce(new.email, new.id::text),
      jsonb_build_object(
        'user_id', new.id,
        'days', v_signup_days,
        'premium_until', v_premium_until
      )
    );
  exception when others then
    raise warning 'Premium 7 hari pendaftar baru gagal untuk %: %',
      new.id, sqlerrm;
  end;

  return new;
end;
$function$;

drop trigger if exists trg_phase2_signup_grant on public.profiles;
create trigger trg_phase2_signup_grant
  after insert on public.profiles
  for each row execute function public.phase2_signup_grant();

-- 4. Referral: total 14 hari, tidak ditumpuk di atas 7 hari.
create or replace function public.referral_phase2_grant_invited()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_enabled boolean;
  v_invited_days integer;
  v_referrer_days integer;
  v_started_at timestamptz;
  v_signup_days integer;
  v_ends_at timestamptz;
  v_referred_created_at timestamptz;
  v_referred_role text;
  v_referrer_role text;
  v_current_premium_until timestamptz;
  v_premium_until timestamptz;
  v_has_first100 boolean;
  v_signup_premium_until timestamptz;
begin
  begin
    select c.enabled, c.invited_days, c.referrer_days, c.started_at
      into v_enabled, v_invited_days, v_referrer_days, v_started_at
      from public.referral_phase2_config() c;
    select s.signup_days, s.ends_at
      into v_signup_days, v_ends_at
      from public.referral_phase2_signup_config() s;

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

    if v_referred_role <> 'student'
       or v_referrer_role <> 'student'
       or v_referred_created_at is null
       or v_referred_created_at < v_started_at - interval '15 minutes'
       or (v_ends_at is not null and v_referred_created_at > v_ends_at)
       or new.created_at > v_referred_created_at + interval '15 minutes' then
      return new;
    end if;

    select exists (
      select 1
        from public.first100_promo_claims k
       where k.user_id = new.referred_user_id
    ) into v_has_first100;

    if v_has_first100 then
      update public.referrals
         set campaign = 'phase2',
             invited_reward_days = v_invited_days,
             referrer_reward_days = v_referrer_days
       where id = new.id;
      return new;
    end if;

    select k.premium_until into v_signup_premium_until
      from public.phase2_signup_claims k
     where k.user_id = new.referred_user_id;

    if v_signup_premium_until is not null then
      -- Sudah menerima 7 hari pendaftar baru: naikkan totalnya
      -- menjadi 14 hari sejak pemberian 7 hari, bukan +14 lagi.
      v_premium_until := greatest(
        coalesce(v_current_premium_until, now()),
        v_signup_premium_until
          + make_interval(days => greatest(v_invited_days - v_signup_days, 0))
      );
    else
      v_premium_until :=
        greatest(coalesce(v_current_premium_until, now()), now())
        + make_interval(days => v_invited_days);
    end if;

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
$function$;

-- 5. Status publik: tambah signup_days/ends_at; enabled mati
-- sesudah ends_at agar tidak ada janji basi.
create or replace function public.get_referral_phase2_status()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'enabled', c.enabled and c.started_at is not null
      and (s.ends_at is null or now() <= s.ends_at),
    'invited_days', c.invited_days,
    'referrer_days', c.referrer_days,
    'signup_days', s.signup_days,
    'started_at', c.started_at,
    'ends_at', s.ends_at,
    'auto_activate', coalesce(
      (select (x.value ->> 'auto_activate')::boolean
         from public.system_settings x
        where x.key = 'referral_phase2'),
      false
    )
  )
  from public.referral_phase2_config() c
  cross join public.referral_phase2_signup_config() s;
$function$;

-- 6. Status admin: jumlah penerima fase 2.
create or replace function public.get_referral_phase2_admin_status()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang dapat melihat status referral fase 2';
  end if;
  return public.get_referral_phase2_status() || jsonb_build_object(
    'signup_recipients',
      (select count(*) from public.phase2_signup_claims),
    'referral_invited_recipients',
      (select count(*) from public.referrals
        where campaign = 'phase2' and invited_granted_at is not null),
    'referrer_rewards',
      (select count(*) from public.referral_rewards r
         join public.referrals f on f.id = r.referral_id
        where f.campaign = 'phase2' and r.status = 'issued')
  );
end;
$function$;

revoke all on function public.get_referral_phase2_admin_status() from public, anon;
grant execute on function public.get_referral_phase2_admin_status() to authenticated;

-- 7. Pengumuman fase 2 diperbarui jujur + diperpanjang
-- sampai 21 Jan 2027 23.59 WIB.
update public.announcements
   set content =
     'Ada kabar baik untuk siswa baru GradeUp. Setiap pendaftar baru langsung dapat Premium gratis 7 hari, aktif otomatis sesudah daftar.' || chr(10) || chr(10) ||
     'Kalau daftar lewat tautan referral teman, Premium gratisnya jadi 14 hari. Pengundang dapat tambahan Premium 7 hari sesudah temannya mengisi kelas dan mengerjakan paket pertamanya. Tidak perlu bayar apa pun.' || chr(10) || chr(10) ||
     'Promo ini berlaku untuk pendaftaran sampai 21 Januari 2027. Ambil tautan referral kamu di menu referral, lalu bagikan ke teman-temanmu. Selamat belajar, semoga makin naik level bersama GradeUp!',
       expires_at = '2027-01-21T16:59:59Z',
       updated_at = now()
 where title = 'Ajak Teman, Sama-Sama Dapat Premium Gratis!'
   and status = 'Published';

-- 8. Pemberian susulan: pendaftar sejak fase 2 aktif yang
-- belum dapat Premium (bukan penerima promo 100/referral).
with cfg as (
  select c.enabled, c.started_at, s.signup_days, s.ends_at
    from public.referral_phase2_config() c
    cross join public.referral_phase2_signup_config() s
),
eligible as (
  select p.id
    from public.profiles p, cfg
   where cfg.enabled
     and lower(coalesce(p.role, '')) = 'student'
     and p.created_at >= cfg.started_at
     and (cfg.ends_at is null or p.created_at <= cfg.ends_at)
     and (p.premium_until is null or p.premium_until <= now())
     and not exists (
       select 1 from public.first100_promo_claims k where k.user_id = p.id)
     and not exists (
       select 1 from public.phase2_signup_claims k where k.user_id = p.id)
),
inserted as (
  insert into public.phase2_signup_claims (user_id, claimed_at, premium_until, days)
  select e.id, now(),
         now() + make_interval(days => (select signup_days from cfg)),
         (select signup_days from cfg)
    from eligible e
  on conflict (user_id) do nothing
  returning user_id, premium_until
)
update public.profiles p
   set is_premium = true,
       plan = 'Premium',
       premium_until = i.premium_until
  from inserted i
 where p.id = i.user_id;

-- 9. Saklar admin tidak menghapus signup_days/ends_at.
create or replace function public.set_referral_phase2_enabled(p_enabled boolean, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_first100_enabled boolean;
  v_first100_quota integer;
  v_first100_claims integer;
  v_invited_days integer;
  v_referrer_days integer;
  v_existing jsonb;
  v_value jsonb;
  v_now timestamptz := now();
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

  select s.value into v_existing
    from public.system_settings s
   where s.key = 'referral_phase2';

  insert into public.system_settings (key, value, description)
  values (
    'referral_phase2',
    jsonb_build_object(
      'enabled', coalesce(p_enabled, false),
      'invited_days', v_invited_days,
      'referrer_days', v_referrer_days,
      'signup_days', coalesce((v_existing ->> 'signup_days')::integer, 7),
      'ends_at', v_existing -> 'ends_at',
      'started_at', case
        when coalesce(p_enabled, false)
          then coalesce(v_existing ->> 'started_at',
            to_char(v_now at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        else null
      end,
      'auto_activate', coalesce(
        (v_existing ->> 'auto_activate')::boolean, true
      ),
      'auto_activated_at', v_existing -> 'auto_activated_at'
    ),
    'Referral fase 2 + pendaftar baru 7 hari sampai 21 Jan 2027 (keputusan user 2026-12-22).'
  )
  on conflict (key) do update
    set value = jsonb_build_object(
          'enabled', coalesce(p_enabled, false),
          'invited_days', v_invited_days,
          'referrer_days', v_referrer_days,
          'signup_days', coalesce(
            (public.system_settings.value ->> 'signup_days')::integer, 7),
          'ends_at', public.system_settings.value -> 'ends_at',
          'started_at', case
            when coalesce(p_enabled, false)
              then coalesce(public.system_settings.value ->> 'started_at',
                to_char(v_now at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
            else public.system_settings.value -> 'started_at'
          end,
          'auto_activate', coalesce(
            (public.system_settings.value ->> 'auto_activate')::boolean,
            true
          ),
          'auto_activated_at',
            public.system_settings.value -> 'auto_activated_at'
        ),
        description = excluded.description,
        updated_at = v_now
  returning value into v_value;

  if coalesce(p_enabled, false) then
    perform public.referral_phase2_publish_launch_announcements(v_now);
  end if;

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
$function$;

-- 10. Teks pengumuman peluncuran yang sama untuk pemakaian ulang.
create or replace function public.referral_phase2_publish_launch_announcements(p_now timestamp with time zone default now())
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update public.announcements
     set expires_at = p_now,
         updated_at = p_now
   where title = 'Premium Gratis 30 Hari untuk 100 Pendaftar Pertama'
     and status = 'Published'
     and published_at <= p_now
     and (expires_at is null or expires_at > p_now);

  if not exists (
    select 1
      from public.announcements
     where title = 'Ajak Teman, Sama-Sama Dapat Premium Gratis!'
  ) then
    insert into public.announcements (
      title, content, category, status,
      published_at, expires_at,
      target_education_level, target_grade
    )
    values (
      'Ajak Teman, Sama-Sama Dapat Premium Gratis!',
      'Ada kabar baik untuk siswa baru GradeUp. Setiap pendaftar baru langsung dapat Premium gratis 7 hari, aktif otomatis sesudah daftar.' || chr(10) || chr(10) ||
      'Kalau daftar lewat tautan referral teman, Premium gratisnya jadi 14 hari. Pengundang dapat tambahan Premium 7 hari sesudah temannya mengisi kelas dan mengerjakan paket pertamanya. Tidak perlu bayar apa pun.' || chr(10) || chr(10) ||
      'Promo ini berlaku untuk pendaftaran sampai 21 Januari 2027. Ambil tautan referral kamu di menu referral, lalu bagikan ke teman-temanmu. Selamat belajar, semoga makin naik level bersama GradeUp!',
      'Umum',
      'Published',
      p_now,
      '2027-01-21T16:59:59Z',
      null,
      null
    );
  end if;
end;
$function$;
