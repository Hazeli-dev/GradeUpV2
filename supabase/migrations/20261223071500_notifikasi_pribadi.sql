-- Notifikasi pribadi siswa, terpisah dari pengumuman umum.
--
-- Pengumuman umum tetap di public.announcements (satu baris untuk
-- banyak siswa, status baca di announcement_reads). Notifikasi
-- pribadi adalah baris khusus satu siswa di tabel ini, misalnya
-- referral diterima dan hadiah Premium. RLS hanya mengizinkan
-- siswa bersangkutan membaca barisnya dan menandai sudah dibaca;
-- tidak ada kebijakan untuk admin, anon, atau siswa lain.
--
-- Hemat database: baris yang sudah dibaca dihapus otomatis oleh
-- pg_cron harian 1 hari sesudah read_at. Yang belum dibaca tetap
-- disimpan sampai dibaca, supaya kabar penting tidak hilang
-- sebelum sempat dilihat. Tidak menyentuh hasil belajar/transaksi.

create table if not exists public.personal_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null
    references public.profiles (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 60),
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 600),
  link_path text check (
    link_path is null
    or (link_path like '/%' and link_path not like '//%')
  ),
  dedupe_key text check (
    dedupe_key is null or char_length(dedupe_key) between 1 and 160
  ),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Satu kejadian tidak boleh menghasilkan notifikasi ganda untuk
-- siswa yang sama, walaupun pemicunya berjalan lebih dari sekali.
create unique index if not exists personal_notifications_dedupe_idx
  on public.personal_notifications (user_id, dedupe_key)
  where dedupe_key is not null;

create index if not exists personal_notifications_user_created_idx
  on public.personal_notifications (user_id, created_at desc);

-- Indeks kecil khusus pembersihan harian.
create index if not exists personal_notifications_read_at_idx
  on public.personal_notifications (read_at)
  where read_at is not null;

alter table public.personal_notifications enable row level security;

drop policy if exists "Students view own personal notifications"
  on public.personal_notifications;
create policy "Students view own personal notifications"
  on public.personal_notifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Students mark own personal notifications read"
  on public.personal_notifications;
create policy "Students mark own personal notifications read"
  on public.personal_notifications
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Siswa hanya boleh membaca dan mengubah read_at miliknya.
-- Judul, isi, penerima, dan waktu buat tidak bisa diubah dari
-- aplikasi; insert/delete hanya lewat fungsi server di bawah.
revoke all on table public.personal_notifications
  from public, anon, authenticated;
grant select on table public.personal_notifications to authenticated;
grant update (read_at) on table public.personal_notifications
  to authenticated;

-- Tanggal Bahasa Indonesia untuk isi notifikasi, misalnya
-- "6 Januari 2027". Zona waktu selalu WIB.
create or replace function public.format_tanggal_id(p_waktu timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select extract(day from p_waktu at time zone 'Asia/Jakarta')::integer
    || ' '
    || (array[
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November',
      'Desember'
    ])[extract(month from p_waktu at time zone 'Asia/Jakarta')::integer]
    || ' '
    || extract(year from p_waktu at time zone 'Asia/Jakarta')::integer;
$$;

revoke execute on function public.format_tanggal_id(timestamptz)
  from public, anon, authenticated;

-- Pembuat notifikasi internal. Kegagalan membuat notifikasi tidak
-- boleh menggagalkan kejadian utamanya (pendaftaran, referral,
-- atau pemberian Premium), mengikuti pola push yang sudah ada.
create or replace function public.create_personal_notification(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link_path text default null,
  p_dedupe_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_user_id is null then
    return null;
  end if;

  insert into public.personal_notifications (
    user_id, kind, title, body, link_path, dedupe_key
  )
  values (
    p_user_id, p_kind, p_title, p_body, p_link_path, p_dedupe_key
  )
  on conflict (user_id, dedupe_key) where dedupe_key is not null
  do nothing
  returning id into v_id;

  return v_id;
exception when others then
  raise warning 'Notifikasi pribadi gagal dibuat untuk %: %',
    p_user_id, sqlerrm;
  return null;
end;
$$;

revoke execute on function public.create_personal_notification(
  uuid, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.create_personal_notification(
  uuid, text, text, text, text, text
) to service_role;

-- Referral tercatat: pengundang menerima kabar referral diterima,
-- yang diundang menerima kabar hadiah Premium bila pemberiannya
-- sudah berjalan. Nama pemicu diawali trg_zz agar berjalan
-- sesudah trg_referral_phase2_grant_invited pada insert yang sama.
create or replace function public.notify_personal_on_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign text;
  v_invited_days integer;
  v_invited_granted_at timestamptz;
  v_invited_premium_until timestamptz;
begin
  select r.campaign,
         r.invited_reward_days,
         r.invited_granted_at,
         r.invited_premium_until
    into v_campaign,
         v_invited_days,
         v_invited_granted_at,
         v_invited_premium_until
    from public.referrals r
   where r.id = new.id;

  if new.referrer_user_id is not null
     and new.referrer_user_id <> new.referred_user_id then
    perform public.create_personal_notification(
      new.referrer_user_id,
      'referral_diterima',
      'Referralmu diterima',
      case
        when v_campaign in ('phase2', 'legacy') then
          'Temanmu bergabung di GradeUp melalui tautan referralmu. '
          || 'Hadiah Premium untukmu akan diberikan setelah temanmu '
          || 'mengisi jenjang dan kelas serta menyelesaikan paket '
          || 'ujian pertamanya.'
        else
          'Temanmu bergabung di GradeUp melalui tautan referralmu. '
          || 'Terima kasih sudah mengajak teman belajar di GradeUp.'
      end,
      '/dashboard/settings',
      'referral:' || new.id || ':pengundang'
    );
  end if;

  if new.referred_user_id is not null
     and v_invited_granted_at is not null
     and coalesce(v_invited_days, 0) > 0 then
    perform public.create_personal_notification(
      new.referred_user_id,
      'hadiah_premium_referral',
      'Kamu mendapat Premium gratis',
      'Kamu menerima Premium gratis selama ' || v_invited_days
        || ' hari dari referral.'
        || case
             when v_invited_premium_until is not null then
               ' Premium aktif sampai '
               || public.format_tanggal_id(v_invited_premium_until)
               || '.'
             else ''
           end
        || ' Selamat belajar!',
      '/dashboard',
      'referral:' || new.id || ':diundang'
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.notify_personal_on_referral()
  from public, anon, authenticated;

drop trigger if exists trg_zz_personal_notif_referral
  on public.referrals;
create trigger trg_zz_personal_notif_referral
  after insert on public.referrals
  for each row
  execute function public.notify_personal_on_referral();

-- Hadiah pengundang diterbitkan sesudah teman yang diundang
-- memenuhi syarat. Tanggal akhir Premium tidak ditulis di sini
-- karena profil diperbarui sesudah baris hadiah dibuat.
create or replace function public.notify_personal_on_referral_reward()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null
     and new.status = 'issued'
     and coalesce(new.reward_days, 0) > 0 then
    perform public.create_personal_notification(
      new.user_id,
      'hadiah_premium_referral',
      'Hadiah referralmu sudah diberikan',
      'Teman yang kamu undang sudah memenuhi syarat. Kamu menerima '
        || 'hadiah Premium gratis selama ' || new.reward_days
        || ' hari dan Premium kamu sudah diperpanjang. '
        || 'Terima kasih sudah mengajak teman belajar di GradeUp.',
      '/dashboard/settings',
      'referral-reward:' || new.id
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.notify_personal_on_referral_reward()
  from public, anon, authenticated;

drop trigger if exists trg_zz_personal_notif_referral_reward
  on public.referral_rewards;
create trigger trg_zz_personal_notif_referral_reward
  after insert on public.referral_rewards
  for each row
  execute function public.notify_personal_on_referral_reward();

-- Premium gratis pendaftar baru fase 2 (misalnya 7 hari tanpa
-- referral). Baris klaim sudah memuat durasi dan tanggal akhir.
create or replace function public.notify_personal_on_phase2_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_personal_notification(
    new.user_id,
    'hadiah_premium',
    'Kamu mendapat Premium gratis',
    'Selamat datang di GradeUp! Kamu menerima Premium gratis selama '
      || new.days || ' hari. Premium aktif sampai '
      || public.format_tanggal_id(new.premium_until)
      || '. Selamat belajar!',
    '/dashboard',
    'phase2-signup:' || new.user_id
  );

  return new;
end;
$$;

revoke execute on function public.notify_personal_on_phase2_signup()
  from public, anon, authenticated;

drop trigger if exists trg_zz_personal_notif_phase2_signup
  on public.phase2_signup_claims;
create trigger trg_zz_personal_notif_phase2_signup
  after insert on public.phase2_signup_claims
  for each row
  execute function public.notify_personal_on_phase2_signup();

-- Premium gratis promo pendaftar pertama. Promonya sudah selesai,
-- tetapi pemicu ini menjaga kabar pribadi tetap benar bila klaim
-- serupa terjadi lagi.
create or replace function public.notify_personal_on_first100_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
begin
  v_days := greatest(
    round(extract(epoch from (new.premium_until - new.claimed_at))
      / 86400)::integer,
    1
  );

  perform public.create_personal_notification(
    new.user_id,
    'hadiah_premium',
    'Kamu mendapat Premium gratis',
    'Selamat! Kamu menerima Premium gratis selama ' || v_days
      || ' hari. Premium aktif sampai '
      || public.format_tanggal_id(new.premium_until)
      || '. Selamat belajar!',
    '/dashboard',
    'first100:' || new.user_id
  );

  return new;
end;
$$;

revoke execute on function public.notify_personal_on_first100_claim()
  from public, anon, authenticated;

drop trigger if exists trg_zz_personal_notif_first100
  on public.first100_promo_claims;
create trigger trg_zz_personal_notif_first100
  after insert on public.first100_promo_claims
  for each row
  execute function public.notify_personal_on_first100_claim();

-- Penukaran kode bonus Premium, misalnya bonus pembelian buku.
-- Kode bonusnya sendiri tidak pernah ditulis ke notifikasi.
create or replace function public.notify_personal_on_bonus_redemption()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_personal_notification(
    new.user_id,
    'hadiah_premium',
    'Premium kamu bertambah',
    'Kode bonus berhasil ditukar. Premium kamu bertambah '
      || new.premium_days || ' hari dan aktif sampai '
      || public.format_tanggal_id(new.premium_until_after)
      || '. Selamat belajar!',
    '/dashboard',
    'bonus-redemption:' || new.id
  );

  return new;
end;
$$;

revoke execute on function public.notify_personal_on_bonus_redemption()
  from public, anon, authenticated;

drop trigger if exists trg_zz_personal_notif_bonus
  on public.premium_bonus_redemptions;
create trigger trg_zz_personal_notif_bonus
  after insert on public.premium_bonus_redemptions
  for each row
  execute function public.notify_personal_on_bonus_redemption();

-- Pembersihan hemat database: hanya notifikasi pribadi yang sudah
-- dibaca lebih dari 1 hari yang dihapus.
create or replace function public.cleanup_read_personal_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.personal_notifications
   where read_at is not null
     and read_at <= pg_catalog.now() - interval '1 day';

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.cleanup_read_personal_notifications()
  from public, anon, authenticated;
grant execute on function public.cleanup_read_personal_notifications()
  to service_role;

-- Harian pukul 02.20 WIB (19.20 UTC), sesudah pembersihan riwayat
-- pengerjaan pukul 02.00 WIB yang sudah ada.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_extension where extname = 'pg_cron'
  ) then
    perform cron.schedule(
      'gradeup-bersihkan-notifikasi-pribadi',
      '20 19 * * *',
      $cron$select public.cleanup_read_personal_notifications()$cron$
    );
  end if;
end;
$$;
