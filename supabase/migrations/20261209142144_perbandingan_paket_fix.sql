-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/perbandingan-paket-fix/perbandingan-paket-fix.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Perbaikan angka paket ujian pada perbandingan paket
-- Disiapkan 2026-12-09 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan.
--
-- Masalah: kartu perbandingan menampilkan "37 paket ujian" saat siswa
-- login, padahal paket ujian terbit ada 752. Penyebab: kebijakan RLS
-- "Public read published exam packages" hanya untuk anon, sedangkan
-- authenticated (siswa) hanya boleh membaca paket kelasnya sendiri
-- ("Students read own grade published exam packages"). Akun Night
-- kelas 2 SD sehingga count dari client = 37 (paket kelas 2).
--
-- Perbaikan: satu RPC agregat publik yang hanya mengembalikan JUMLAH
-- paket ujian terbit (status Published, is_active, is_published).
-- Tanpa judul, tanpa isi soal, tanpa data pribadi. Pola sama dengan
-- get_course_lesson_counts.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_published_exam_package_count()
 RETURNS integer
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT count(*)::integer
  FROM public.exam_packages
  WHERE status = 'Published'
    AND is_active IS TRUE
    AND is_published IS TRUE;
$function$;

REVOKE ALL ON FUNCTION public.get_published_exam_package_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_published_exam_package_count()
  TO anon, authenticated;

COMMIT;
