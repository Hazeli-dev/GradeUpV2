-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/hapus-user-tidak-aktif/hapus-user-tidak-aktif.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Pembersihan pengguna Free tidak aktif — GradeUp
-- Keputusan user (2026-12-09): batas bawaan 6 bulan, bisa diubah
-- admin dari menu Pengaturan > Pembersihan Pengguna.
--
-- ATURAN (satu-satunya sumber kebenaran ada di server):
--   Kandidat hapus HANYA bila SEMUA terpenuhi:
--   1. profiles.role = 'student'  (admin TIDAK PERNAH kandidat)
--   2. Bukan Premium aktif: is_premium IS NOT TRUE
--      ATAU premium_until < now()  (Premium habis = Free;
--      Premium tanpa tanggal akhir = Premium permanen, aman)
--   3. Terakhir terlihat lebih tua dari now() - months bulan,
--      terakhir terlihat = GREATEST(profiles.created_at,
--      aktivitas belajar terakhir, ujian terakhir,
--      auth.users.last_sign_in_at)
--   months divalidasi server: dipaksa ke rentang 1..24.
--   enabled = false -> tidak menghapus apa pun.
--
-- PENGAMAN:
--   - Fungsi inti (config/kandidat/core) TIDAK di-GRANT ke
--     anon/authenticated; hanya pemilik database (postgres,
--     dipakai pg_cron) yang bisa menjalankannya langsung.
--   - RPC status & jalankan hanya untuk admin (cek role di
--     dalam fungsi), SECURITY DEFINER, search_path kosong.
--   - Penghapusan per pengguna dibungkus subtransaksi: satu
--     pengguna gagal tidak menggagalkan yang lain, kegagalan
--     dihitung dan dilaporkan (failed_count).
--
-- DATA YANG DIBERSIHKAN SAAT MENGHAPUS (dari skema nyata
-- pg_constraint, diperiksa 2026-12-09):
--   Dihapus eksplisit:
--     promo_redemptions, referral_rewards, referrals
--     (sebagai referred maupun referrer), referral_codes
--     [FK tanpa CASCADE, akan memblokir hapus profiles],
--     exam_attempts [FK SET NULL, dihapus agar hasil ujian
--     tidak jadi yatim], exam_result_archive [tanpa FK].
--   promo_codes.assigned_user_id di-NULL-kan (kode promo
--     tetap ada, lepas dari pengguna).
--   Cascade dari profiles:
--     lesson_assessment_attempts (+ lesson_assessment_answers),
--     lesson_progress, lesson_section_progress,
--     parent_report_links, student_achievements,
--     student_learning_schedules, xp_transactions.
--   Cascade dari auth.users:
--     adventure_sessions (+ adventure_session_questions),
--     announcement_reads, chat_conversations
--     (+ chat_messages di dalamnya), learning_activities,
--     student_bookmarks, student_favorite_courses,
--     user_settings, serta tabel auth (identities, sessions,
--     mfa, oauth, one_time_tokens, webauthn).
--   SET NULL otomatis (baris dipertahankan, lepas pengguna):
--     announcements.created_by, chat_messages.sender_id
--     (pesan di percakapan orang lain tetap terbaca),
--     auth.scim_users.user_id.
--
-- TRANSAKSI KEUANGAN — TIDAK DIHAPUS:
--   transactions.user_id dan payment_transactions.user_id
--   menjadi NULL lewat FK ON DELETE SET NULL yang sudah ada.
--   Catatan keuangan (jumlah, invoice, status, metode)
--   dipertahankan untuk pembukuan, tetapi tidak lagi terhubung
--   ke akun mana pun. Menghapus catatan keuangan diam-diam
--   akan merusak integritas laporan pembayaran.
--
-- Catatan: profiles.id TIDAK punya FK ke auth.users, jadi
-- keduanya dihapus eksplisit. File storage tidak disentuh
-- (avatar GradeUp bawaan, tidak ada upload pengguna).
--
-- Idempoten: aman dijalankan ulang; seed konfigurasi tidak
-- menimpa pengaturan admin yang sudah ada.
-- ============================================================

-- 1. Konfigurasi bawaan (hanya bila belum ada) --------------
insert into public.system_settings (key, value, description)
values (
  'inactive_cleanup_config',
  '{"enabled": true, "months": 6}'::jsonb,
  'Pembersihan otomatis siswa Free tidak aktif: enabled + batas bulan (1-24).'
)
on conflict (key) do nothing;

-- 2. Baca konfigurasi tervalidasi (internal) ----------------
create or replace function public.inactive_cleanup_config()
returns table (enabled boolean, months integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((s.value ->> 'enabled')::boolean, true),
    least(24, greatest(1,
      case
        when (s.value ->> 'months') ~ '^[0-9]+$'
          then (s.value ->> 'months')::integer
        else 6
      end))
  from (select 1) as satu
  left join public.system_settings s
    on s.key = 'inactive_cleanup_config';
$$;

-- 3. Definisi kandidat (internal, dipakai status & eksekusi)
create or replace function public.inactive_cleanup_candidates(p_months integer)
returns table (
  user_id uuid,
  display_name text,
  email text,
  registered_at timestamptz,
  last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.name), ''), p.email, '(tanpa nama)'),
    p.email,
    p.created_at,
    terlihat.terakhir
  from public.profiles p
  left join auth.users u on u.id = p.id
  cross join lateral (
    select greatest(
      p.created_at,
      (select max(la.created_at)
         from public.learning_activities la
        where la.user_id = p.id),
      (select max(ea.created_at)
         from public.exam_attempts ea
        where ea.user_id = p.id),
      u.last_sign_in_at
    ) as terakhir
  ) terlihat
  where p.role = 'student'
    and (p.is_premium is not true or p.premium_until < now())
    and terlihat.terakhir is not null
    and terlihat.terakhir
        < now() - make_interval(months => least(24, greatest(1, p_months)))
  order by terlihat.terakhir asc;
$$;

-- 4. Cek admin (internal) -----------------------------------
create or replace function public.inactive_cleanup_assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  ) then
    raise exception 'Hanya admin yang boleh mengakses pembersihan pengguna.';
  end if;
end;
$$;

-- 5. Fungsi inti eksekusi (internal; pg_cron + RPC admin) ---
create or replace function public.inactive_cleanup_core()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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

  return jsonb_build_object(
    'deleted_count', jsonb_array_length(v_terhapus),
    'deleted', v_terhapus,
    'failed_count', v_gagal,
    'skipped', false,
    'enabled', true,
    'months', v_months
  );
end;
$$;

-- 6. RPC status untuk admin ---------------------------------
create or replace function public.get_inactive_cleanup_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_months integer;
  v_total integer;
  v_daftar jsonb;
begin
  perform public.inactive_cleanup_assert_admin();

  select c.enabled, c.months into v_enabled, v_months
  from public.inactive_cleanup_config() c;

  select count(*) into v_total
  from public.inactive_cleanup_candidates(v_months);

  select coalesce(jsonb_agg(jsonb_build_object(
           'display_name', k.display_name,
           'email', k.email,
           'registered_at', k.registered_at,
           'last_seen_at', k.last_seen_at
         ) order by k.last_seen_at asc), '[]'::jsonb)
    into v_daftar
  from (
    select *
    from public.inactive_cleanup_candidates(v_months)
    limit 100
  ) k;

  return jsonb_build_object(
    'enabled', v_enabled,
    'months', v_months,
    'candidate_count', v_total,
    'candidates', v_daftar
  );
end;
$$;

-- 7. RPC jalankan sekarang untuk admin ----------------------
create or replace function public.run_inactive_cleanup()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.inactive_cleanup_assert_admin();
  return public.inactive_cleanup_core();
end;
$$;

-- 8. Hak akses: internal tertutup, RPC admin saja -----------
revoke all on function public.inactive_cleanup_config() from public;
revoke all on function public.inactive_cleanup_candidates(integer) from public;
revoke all on function public.inactive_cleanup_assert_admin() from public;
revoke all on function public.inactive_cleanup_core() from public;
revoke all on function public.get_inactive_cleanup_status() from public;
revoke all on function public.run_inactive_cleanup() from public;

-- Jaga-jaga bila grant lama pernah diberikan ke peran API.
revoke all on function public.inactive_cleanup_config() from anon, authenticated;
revoke all on function public.inactive_cleanup_candidates(integer) from anon, authenticated;
revoke all on function public.inactive_cleanup_assert_admin() from anon, authenticated;
revoke all on function public.inactive_cleanup_core() from anon, authenticated;

grant execute on function public.get_inactive_cleanup_status() to authenticated;
grant execute on function public.run_inactive_cleanup() to authenticated;

-- 9. Jadwal mingguan: Senin 03.00 WIB = Minggu 20.00 UTC ----
do $$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'gradeup-hapus-user-tidak-aktif'
  ) then
    perform cron.schedule(
      'gradeup-hapus-user-tidak-aktif',
      '0 20 * * 0',
      'select public.inactive_cleanup_core()'
    );
  end if;
end;
$$;
