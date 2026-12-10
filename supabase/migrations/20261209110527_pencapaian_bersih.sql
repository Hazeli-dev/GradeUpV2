-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/pencapaian-bersih/pencapaian-bersih.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- Pembersihan Halaman Pencapaian GradeUp
-- Disiapkan 2026-12-09 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan.
--
-- Satu RPC baca-saja: hitungan progres badge pengguna yang sedang
-- login, memakai sumber dan definisi yang SAMA PERSIS dengan
-- check_and_unlock_achievements():
--   * pelajaran selesai = materi berbeda dari learning_activities
--     status 'completed' yang masih ada di course_lessons
--   * ujian selesai     = exam_attempts status 'completed'
--   * skor terbaik      = max(score) ujian selesai
-- Tanpa tabel baru (hemat database Supabase Free). Aturan, syarat,
-- dan XP badge TIDAK diubah; kolom lama tidak dihapus.
-- =====================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_my_achievement_progress()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_completed_lessons integer := 0;
  v_completed_exams integer := 0;
  v_best_score numeric := NULL;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT count(DISTINCT s.lesson_id)::integer
  INTO v_completed_lessons
  FROM (
    SELECT COALESCE(
             NULLIF(btrim(la.metadata ->> 'lesson_id'), ''),
             CASE
               WHEN la.activity_type = 'reading'
                 THEN la.reference_id::text
             END
           ) AS lesson_id
    FROM public.learning_activities la
    WHERE la.user_id = v_user_id
      AND la.status = 'completed'
  ) s
  JOIN public.course_lessons cl
    ON cl.id::text = s.lesson_id;

  SELECT count(*)::integer,
         max(ea.score)
  INTO v_completed_exams, v_best_score
  FROM public.exam_attempts ea
  WHERE ea.user_id = v_user_id
    AND ea.status = 'completed';

  RETURN jsonb_build_object(
    'completed_lessons', v_completed_lessons,
    'completed_exams', v_completed_exams,
    'best_score', v_best_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_achievement_progress()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_achievement_progress()
  TO authenticated;

COMMIT;
