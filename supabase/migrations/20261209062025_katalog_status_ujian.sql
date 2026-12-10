-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/katalog-status-ujian/katalog-status-ujian.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Katalog "0 Pelajaran" + Status Ujian Basi
-- Disiapkan 2026-12-09 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan.
--
-- Masalah: kartu katalog menampilkan "0 Pelajaran" untuk semua kursus.
-- Penyebab: courses tidak punya kolom penghitung, frontend mengisi 0,
-- dan RLS course_lessons/course_modules menyembunyikan pelajaran kursus
-- Premium dari anon/siswa non-Premium (169 dari 177 kursus Published
-- adalah Premium), jadi hitungan dari client tidak bisa benar.
--
-- Perbaikan: satu RPC agregat yang hanya mengembalikan course_id +
-- jumlah pelajaran terbit per kursus Published. Tanpa isi materi,
-- tanpa data pribadi. Satu panggilan untuk seluruh katalog.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_course_lesson_counts()
 RETURNS TABLE (course_id uuid, lesson_count integer)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT
    c.id AS course_id,
    count(l.id) FILTER (
      WHERE l.is_published IS TRUE
        AND m.is_published IS TRUE
    )::integer AS lesson_count
  FROM public.courses c
  LEFT JOIN public.course_modules m
    ON m.course_id = c.id
  LEFT JOIN public.course_lessons l
    ON l.module_id = m.id
  WHERE c.status = 'Published'
  GROUP BY c.id;
$function$;

REVOKE ALL ON FUNCTION public.get_course_lesson_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_course_lesson_counts()
  TO anon, authenticated;

COMMIT;
