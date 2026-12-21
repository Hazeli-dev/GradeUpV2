-- ============================================================
-- Referral fase 2 GradeUp — AKTIF OTOMATIS saat kuota habis
-- Keputusan user 2026-12-21 16.59 WIB:
--   "Ya, aktifkan otomatis begitu kuota 100 habis, tanpa jeda".
--
-- Mekanisme dormant dari migrasi 20261221160000 tetap berlaku:
--   * pendaftar lewat referral sesudah aktivasi: Premium 14 hari;
--   * pengundang: Premium 7 hari sesudah temannya mengisi
--     jenjang/kelas DAN menyelesaikan paket pertamanya;
--   * tanpa syarat pembayaran, tidak ditumpuk promo 100.
--
-- Yang ditambah migrasi ini:
--   * Trigger pada first100_promo_claims: klaim yang membuat
--     kuota penuh mengaktifkan fase 2 DALAM TRANSAKSI YANG SAMA,
--     menarik pengumuman promo 100, dan menampilkan pengumuman
--     referral pada saat yang sama. Tidak menunggu pantauan
--     berkala, jadi tidak ada jeda untuk pendaftar berikutnya.
--   * Pendaftar ke-100 tetap menerima Premium 30 hari promo 100
--     (klaimnya tercatat lebih dulu); hadiah referral 14 hari
--     tidak ditumpuk di atasnya.
--   * Pendaftar yang profilnya dibuat sesaat sebelum aktivasi
--     karena antre kunci kuota (concurrent signup) tetap dapat
--     14 hari bila referralnya tercatat sesudah aktivasi dan
--     dalam 15 menit sesudah profil dibuat.
--   * Aktivasi otomatis hanya sekali (auto_activated_at);
--     penonaktifan manual sesudahnya tidak dibatalkan trigger.
--   * Bila kuota ternyata sudah penuh saat migrasi diterapkan,
--     aktivasi langsung terjadi di akhir migrasi ini.
--
-- Hemat database: satu trigger pada tabel klaim yang berhenti
-- bertambah sesudah kuota penuh, tanpa polling/riwayat baru.
-- Idempoten: aman dijalankan ulang.
-- ============================================================

-- 1. Tandai konfigurasi: aktivasi otomatis disetujui user ---
insert into public.system_settings (key, value, description)
values (
  'referral_phase2',
  jsonb_build_object(
    'enabled', false,
    'invited_days', 14,
    'referrer_days', 7,
    'started_at', null,
    'auto_activate', true,
    'auto_activated_at', null
  ),
  'Referral fase 2: aktif otomatis begitu kuota promo 100 habis (keputusan user 2026-12-21), pengumuman referral tampil dan pengumuman promo 100 ditarik pada saat yang sama.'
)
on conflict (key) do update
  set value = public.system_settings.value
        || jsonb_build_object(
             'auto_activate', true,
             'auto_activated_at',
               coalesce(
                 public.system_settings.value -> 'auto_activated_at',
                 'null'::jsonb
               )
           ),
      description = excluded.description,
      updated_at = now();

-- 2. Status publik ikut membawa penanda otomatis ------------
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
    'started_at', c.started_at,
    'auto_activate', coalesce(
      (select (s.value ->> 'auto_activate')::boolean
         from public.system_settings s
        where s.key = 'referral_phase2'),
      false
    )
  )
  from public.referral_phase2_config() c;
$$;

revoke all on function public.get_referral_phase2_status() from public;
grant execute on function public.get_referral_phase2_status()
  to anon, authenticated;

-- 3. Tukar pengumuman pada saat aktivasi --------------------
-- Pengumuman promo 100 ditarik (jendela diakhiri, baris tidak
-- dihapus) dan pengumuman referral ditampilkan 30 hari.
-- Teks polos sesuai draf yang disiapkan 2026-12-21.
create or replace function public.referral_phase2_publish_launch_announcements(
  p_now timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
      'Belajar lebih seru kalau bareng teman. Ajak temanmu daftar GradeUp lewat tautan referral kamu.' || chr(10) || chr(10) ||
      'Teman yang kamu ajak langsung dapat Premium gratis 14 hari. Kamu dapat tambahan Premium 7 hari sesudah temanmu mengisi kelas dan mengerjakan paket pertamanya. Tidak perlu bayar apa pun.' || chr(10) || chr(10) ||
      'Ambil tautan referral kamu di menu referral, lalu bagikan ke teman-temanmu. Selamat belajar, semoga makin naik level bersama GradeUp!',
      'Umum',
      'Published',
      p_now,
      p_now + interval '30 days',
      null,
      null
    );
  end if;
end;
$$;

revoke all on function public.referral_phase2_publish_launch_announcements(timestamptz)
  from public, anon, authenticated;

-- 4. Aktivasi otomatis tepat saat kuota penuh ---------------
create or replace function public.referral_phase2_auto_activate()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_value jsonb;
  v_quota integer;
  v_claims integer;
  v_now timestamptz := now();
  v_now_text text;
begin
  -- Kunci baris konfigurasi: aktivasi hanya boleh terjadi sekali
  -- walau ada klaim bersamaan.
  select s.value into v_value
    from public.system_settings s
   where s.key = 'referral_phase2'
   for update;

  if v_value is null
     or coalesce((v_value ->> 'enabled')::boolean, false)
     or coalesce((v_value ->> 'auto_activate')::boolean, false) = false
     or (v_value ->> 'auto_activated_at') is not null then
    return false;
  end if;

  select c.quota into v_quota
    from public.first100_promo_config() c;

  select count(*) into v_claims
    from public.first100_promo_claims;

  if v_claims < coalesce(v_quota, 100) then
    return false;
  end if;

  v_now_text := to_char(v_now at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');

  update public.system_settings
     set value = v_value || jsonb_build_object(
           'enabled', true,
           'started_at', v_now_text,
           'auto_activated_at', v_now_text
         ),
         updated_at = v_now
   where key = 'referral_phase2';

  perform public.referral_phase2_publish_launch_announcements(v_now);

  perform public.admin_audit_write(
    'referral_fase2_aktif_otomatis',
    'referral_phase2',
    jsonb_build_object(
      'claims', v_claims,
      'quota', coalesce(v_quota, 100),
      'started_at', v_now_text
    )
  );

  return true;
end;
$$;

revoke all on function public.referral_phase2_auto_activate()
  from public, anon, authenticated;

create or replace function public.referral_phase2_on_first100_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Tanpa exception handler yang menelan kegagalan: aktivasi
  -- adalah bagian dari transaksi klaim ke-100. Fungsi ini
  -- sengaja dibuat sederhana dan teruji agar tidak menggagalkan
  -- klaim; kegagalan apa pun akan terlihat, bukan diam-diam
  -- meninggalkan jeda.
  perform public.referral_phase2_auto_activate();
  return new;
end;
$$;

revoke all on function public.referral_phase2_on_first100_claim()
  from public, anon, authenticated;

drop trigger if exists trg_referral_phase2_auto_activate
  on public.first100_promo_claims;
create trigger trg_referral_phase2_auto_activate
  after insert on public.first100_promo_claims
  for each row
  execute function public.referral_phase2_on_first100_claim();

-- 5. Aktivasi manual admin memakai pertukaran pengumuman yang
--    sama dan tidak menghapus penanda otomatis ---------------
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
      'started_at', case
        when coalesce(p_enabled, false)
          then to_char(v_now at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        else null
      end,
      'auto_activate', coalesce(
        (v_existing ->> 'auto_activate')::boolean, true
      ),
      'auto_activated_at', v_existing -> 'auto_activated_at'
    ),
    'Referral fase 2: aktif otomatis begitu kuota promo 100 habis (keputusan user 2026-12-21), pengumuman referral tampil dan pengumuman promo 100 ditarik pada saat yang sama.'
  )
  on conflict (key) do update
    set value = jsonb_build_object(
          'enabled', coalesce(p_enabled, false),
          'invited_days', v_invited_days,
          'referrer_days', v_referrer_days,
          'started_at', case
            when coalesce(p_enabled, false)
              then to_char(v_now at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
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
$$;

revoke all on function public.set_referral_phase2_enabled(boolean, boolean)
  from public, anon;
grant execute on function public.set_referral_phase2_enabled(boolean, boolean)
  to authenticated;

-- 6. Hadiah pendaftar: tutup celah antrean pendaftaran ------
-- Sama seperti migrasi dormant, kecuali profil yang dibuat
-- sampai 15 menit SEBELUM started_at tetap diterima bila
-- referralnya tercatat sesudah aktivasi. Ini menutup kasus
-- pendaftar bersamaan yang profilnya dibuat sebelum klaim
-- ke-100 selesai, tetapi referralnya baru tercatat sesudahnya.
-- Penerima promo 100 tetap tidak ditumpuk 14 hari.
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

    -- Hanya pendaftaran baru di sekitar peluncuran. Batas 15
    -- menit di kedua sisi membedakan referral saat signup dari
    -- apply kode belakangan pada akun lama, sekaligus menutup
    -- antrean pendaftaran bersamaan saat kuota habis.
    if v_referred_role <> 'student'
       or v_referrer_role <> 'student'
       or v_referred_created_at is null
       or v_referred_created_at < v_started_at - interval '15 minutes'
       or new.created_at > v_referred_created_at + interval '15 minutes' then
      return new;
    end if;

    select exists (
      select 1
        from public.first100_promo_claims k
       where k.user_id = new.referred_user_id
    ) into v_has_first100;

    if v_has_first100 then
      -- Sudah menerima 30 hari promo 100 (termasuk pendaftar
      -- ke-100); jangan ditumpuk. Referral tetap ditandai
      -- fase 2 agar pengundang dapat memenuhi syarat lewat
      -- aktivitas temannya.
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

-- 7. Bila kuota sudah penuh saat migrasi ini diterapkan,
--    aktifkan sekarang juga; bila belum, tidak terjadi apa-apa.
select public.referral_phase2_auto_activate();
