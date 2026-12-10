-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/katalog-anon-fix/katalog-anon-fix.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Katalog pengunjung gagal: policy courses anon memanggil is_gradeup_admin()
-- tetapi anon tidak punya EXECUTE sehingga query ditolak permission denied.
-- Fungsi hanya memeriksa auth.uid() sendiri; anon selalu false. Aman.
GRANT EXECUTE ON FUNCTION public.is_gradeup_admin() TO anon;
