-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/hapus-pengguna-admin/hapus-pengguna-admin.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- GradeUp — Menu Hapus Pengguna di Manajemen Pengguna admin
-- Perintah user Golfly 2026-12-09.
--
-- RPC admin_delete_user(p_user_id): admin menghapus satu
-- pengguna secara permanen dari halaman Pengguna.
-- Jalur pembersihan SAMA dengan pembersihan pengguna tidak
-- aktif (inactive_cleanup_core, PR #39, terbukti end-to-end):
-- FK penghalang eksplisit dibersihkan, profiles + auth.users
-- dihapus (cascade data belajar), catatan keuangan
-- dipertahankan anonim (user_id SET NULL).
-- Tambahan eksplisit: klaim promo 100 pertama +
-- log pengingat Premium (tidak punya FK cascade) ikut
-- dihapus — kuota promo kembali bila penerima terhapus.
--
-- Pengaman server: hanya admin; akun admin tidak bisa
-- dihapus; akun sendiri tidak bisa dihapus.
-- Idempoten (create or replace). Diterapkan pimpinan via
-- stdin sb_exec (tidak punya opsi --file).
-- =====================================================

create or replace function public.admin_delete_user(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target record;
  v_was_promo_recipient boolean := false;
begin
  if auth.uid() is null or not public.is_gradeup_admin() then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'not_admin',
      'message', 'Hanya admin yang boleh menghapus pengguna.'
    );
  end if;

  if p_user_id is null then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'not_found',
      'message', 'Pengguna tidak ditemukan (mungkin sudah terhapus).'
    );
  end if;

  if p_user_id = auth.uid() then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'self',
      'message', 'Akun sendiri yang sedang login tidak bisa dihapus.'
    );
  end if;

  select p.id,
         coalesce(nullif(p.full_name, ''), nullif(p.name, ''), 'Tanpa Nama') as display_name,
         p.email,
         p.role,
         p.plan,
         p.is_premium,
         p.premium_until
    into v_target
    from public.profiles p
   where p.id = p_user_id;

  if not found then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'not_found',
      'message', 'Pengguna tidak ditemukan (mungkin sudah terhapus).'
    );
  end if;

  if v_target.role = 'admin' then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'admin_account',
      'message', 'Akun admin tidak bisa dihapus. Jadikan siswa dulu bila memang harus dihapus.'
    );
  end if;

  v_was_promo_recipient := exists (
    select 1 from public.first100_promo_claims c
     where c.user_id = p_user_id
  );

  -- Catat audit SEBELUM data hilang (nama/email + aktor
  -- tercatat oleh admin_audit_write dari auth.uid()).
  perform public.admin_audit_write(
    'hapus_pengguna',
    coalesce(v_target.email, v_target.display_name),
    jsonb_build_object(
      'user_id', v_target.id,
      'display_name', v_target.display_name,
      'email', v_target.email,
      'role', v_target.role,
      'plan', v_target.plan,
      'is_premium', v_target.is_premium,
      'premium_until', v_target.premium_until,
      'was_first100_promo_recipient', v_was_promo_recipient
    )
  );

  -- Lepaskan kode promo dari pengguna (kode tetap ada).
  update public.promo_codes
     set assigned_user_id = null
   where assigned_user_id = p_user_id;

  -- FK tanpa CASCADE: hapus eksplisit agar tidak memblokir
  -- (sama persis dengan inactive_cleanup_core).
  delete from public.promo_redemptions where user_id = p_user_id;
  delete from public.referral_rewards where user_id = p_user_id;
  delete from public.referrals
   where referred_user_id = p_user_id
      or referrer_user_id = p_user_id;
  delete from public.referral_codes where user_id = p_user_id;

  -- Hasil ujian + arsipnya (FK SET NULL akan meninggalkan yatim).
  delete from public.exam_attempts where user_id = p_user_id;
  delete from public.exam_result_archive where user_id = p_user_id;

  -- Tanpa FK cascade: klaim promo 100 pertama (kuota kembali)
  -- dan log pengingat Premium.
  delete from public.first100_promo_claims where user_id = p_user_id;
  delete from public.premium_reminder_log where user_id = p_user_id;

  -- Profil: cascade data belajar, badge, tautan laporan
  -- orang tua; transactions.user_id menjadi NULL (catatan
  -- keuangan dipertahankan anonim).
  delete from public.profiles where id = p_user_id;

  -- Akun login: cascade aktivitas, chat, bookmark, dll;
  -- payment_transactions.user_id menjadi NULL (keuangan
  -- dipertahankan anonim).
  delete from auth.users where id = p_user_id;

  return jsonb_build_object(
    'deleted', true,
    'display_name', v_target.display_name,
    'email', v_target.email,
    'was_first100_promo_recipient', v_was_promo_recipient,
    'message', 'Pengguna ' || v_target.display_name ||
      coalesce(' (' || v_target.email || ')', '') ||
      ' berhasil dihapus permanen.' ||
      case when v_was_promo_recipient
        then ' Klaim promo 100 pertamanya ikut terhapus sehingga kuota kembali.'
        else '' end
  );
end;
$$;

revoke all on function public.admin_delete_user(uuid)
  from public, anon;
grant execute on function public.admin_delete_user(uuid)
  to authenticated;
