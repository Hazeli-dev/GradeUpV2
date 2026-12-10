-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/sertifikat-bukti/perbaikan-rpc-sertifikat.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Perbaikan get_my_certificates: jsonb_agg(cert ORDER BY cert.completed_at) error 42P01
-- (cert adalah alias kolom, bukan tabel). Urutkan dari kolom completed_at subquery.
-- BELUM DITERAPKAN ke produksi; menunggu persetujuan pimpinan/user.

CREATE OR REPLACE FUNCTION public.get_my_certificates()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_student_name text;
  v_certificates jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT COALESCE(
           NULLIF(btrim(p.full_name), ''),
           NULLIF(btrim(p.name), ''),
           'Siswa GradeUp'
         )
  INTO v_student_name
  FROM public.profiles p
  WHERE p.id = v_user_id;

  WITH completed AS (
    -- Pelajaran yang sudah selesai + kapan terakhir diselesaikan.
    SELECT s.lesson_id, max(s.created_at) AS last_completed_at
    FROM (
      SELECT COALESCE(
               NULLIF(btrim(la.metadata ->> 'lesson_id'), ''),
               CASE
                 WHEN la.activity_type = 'reading'
                   THEN la.reference_id::text
               END
             ) AS lesson_id,
             la.created_at
      FROM public.learning_activities la
      WHERE la.user_id = v_user_id
        AND la.status = 'completed'
    ) s
    WHERE s.lesson_id IS NOT NULL
    GROUP BY s.lesson_id
  ),
  course_lessons_published AS (
    SELECT c.id AS course_id,
           c.title AS course_title,
           c.category AS category_name,
           l.id AS lesson_id
    FROM public.courses c
    JOIN public.course_modules m ON m.course_id = c.id
    JOIN public.course_lessons l ON l.module_id = m.id
    WHERE c.status = 'Published'
      AND l.is_published IS TRUE
  )
  SELECT COALESCE(jsonb_agg(cert ORDER BY completed_at DESC), '[]'::jsonb)
  INTO v_certificates
  FROM (
    SELECT jsonb_build_object(
             'course_id', clp.course_id,
             'course_title', clp.course_title,
             'category_name', clp.category_name,
             'lessons_total', count(*)::integer,
             'completed_at', max(comp.last_completed_at)
           ) AS cert,
           max(comp.last_completed_at) AS completed_at
    FROM course_lessons_published clp
    LEFT JOIN completed comp
      ON comp.lesson_id = clp.lesson_id::text
    GROUP BY clp.course_id, clp.course_title, clp.category_name
    HAVING count(*) > 0
       AND count(comp.lesson_id) = count(*)
  ) certs;

  RETURN jsonb_build_object(
    'student_name', COALESCE(v_student_name, 'Siswa GradeUp'),
    'certificates', COALESCE(v_certificates, '[]'::jsonb)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_my_certificates() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_certificates() TO authenticated;
