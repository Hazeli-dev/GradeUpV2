-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: definisi fungsi persis dari backup skema ~/workspace/gradeup/backups/gradeup-backup-20261209-1110/schema.json.gz (file SQL asal penerapan langsung tidak tersimpan); aturan final dipilih user 2026-12-09 05.47 WIB
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- Catatan: detail jawaban ujian disimpan maks 50 ujian selesai terakhir per siswa; detail checkpoint/aktivitas started/Adventure >2 bulan dihapus; hasil belajar tetap selamanya. Pencabutan EXECUTE publik ada di migrasi admin_kelompok_1.
-- ============================================================

CREATE OR REPLACE FUNCTION public.cleanup_old_exam_attempts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cleaned integer;
BEGIN
  UPDATE public.exam_attempts e
  SET answers = NULL,
      question_snapshot = NULL,
      question_ids = NULL
  WHERE e.status = 'completed'
    AND (e.answers IS NOT NULL
         OR e.question_snapshot IS NOT NULL
         OR e.question_ids IS NOT NULL)
    AND e.id IN (
      SELECT ranked.id
      FROM (
        SELECT id,
               row_number() OVER (
                 PARTITION BY user_id
                 ORDER BY created_at DESC, id DESC
               ) AS rn
        FROM public.exam_attempts
        WHERE status = 'completed'
      ) ranked
      WHERE ranked.rn > 50
    );

  GET DIAGNOSTICS v_cleaned = ROW_COUNT;

  RETURN v_cleaned;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cleanup_old_work_history()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_total integer := 0;
  v_count integer;
BEGIN
  -- Detail jawaban ujian (hasil ujian tetap).
  v_total := v_total + public.cleanup_old_exam_attempts();

  -- Detail jawaban checkpoint (hasil checkpoint di
  -- lesson_assessment_attempts tetap).
  DELETE FROM public.lesson_assessment_answers
  WHERE created_at < now() - interval '2 months';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_total := v_total + v_count;

  -- Aktivitas belajar yang hanya "started" dan tidak pernah selesai.
  -- Aktivitas "completed" TIDAK dihapus: bahan statistik hasil belajar.
  DELETE FROM public.learning_activities
  WHERE status = 'started'
    AND created_at < now() - interval '2 months';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_total := v_total + v_count;

  -- Sesi game Adventure lama (detail soal per sesi).
  DELETE FROM public.adventure_session_questions q
  USING public.adventure_sessions s
  WHERE q.session_id = s.id
    AND s.created_at < now() - interval '2 months';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_total := v_total + v_count;

  DELETE FROM public.adventure_sessions
  WHERE created_at < now() - interval '2 months';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_total := v_total + v_count;

  RETURN v_total;
END;
$function$;

-- Jadwal pg_cron yang tercatat di backup skema yang sama:
-- jobname 'gradeup-clear-expired-answers', schedule '0 19 * * *' (UTC,
-- = 02.00 WIB), command 'SELECT public.cleanup_old_work_history();'
select cron.schedule('gradeup-clear-expired-answers', '0 19 * * *', 'SELECT public.cleanup_old_work_history();');
