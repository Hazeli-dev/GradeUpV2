-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/banner-promo-publik/banner-promo-publik.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Banner promo sisa kuota di halaman publik — GradeUp
-- Keputusan user Golfly (2026-12-09): banner promo 100
-- pendaftar pertama di beranda, halaman harga, dan halaman
-- daftar, menampilkan sisa kuota nyata.
--
-- RPC publik ini HANYA mengembalikan angka agregat
-- {enabled, quota, days, claimed, remaining}. Tidak ada nama,
-- email, atau data penerima mana pun. Bila konfigurasi promo
-- belum ada, first100_promo_config() mengembalikan
-- enabled=false sehingga banner tidak tampil.
--
-- Idempoten: aman dijalankan ulang. Membutuhkan SQL promo
-- 100 pendaftar pertama (first100_promo_config +
-- first100_promo_claims) sudah diterapkan.
-- ============================================================

create or replace function public.get_first100_promo_public_status()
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
  v_claimed integer;
begin
  select c.enabled, c.quota, c.days
    into v_enabled, v_quota, v_days
    from public.first100_promo_config() c;

  select count(*) into v_claimed
    from public.first100_promo_claims;

  return jsonb_build_object(
    'enabled', coalesce(v_enabled, false),
    'quota', v_quota,
    'days', v_days,
    'claimed', v_claimed,
    'remaining', greatest(0, v_quota - v_claimed)
  );
end;
$$;

revoke all on function public.get_first100_promo_public_status() from public;
grant execute on function public.get_first100_promo_public_status()
  to anon, authenticated;
