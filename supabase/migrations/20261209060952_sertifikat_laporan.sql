-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/sertifikat-laporan/sertifikat-laporan.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Sertifikat Kursus + Laporan Orang Tua
-- Disiapkan 2026-12-09 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan.
--
-- Definisi kursus selesai (sesuai skema nyata):
--   courses.status = 'Published' dan SEMUA course_lessons
--   is_published = true pada kursus itu sudah selesai menurut
--   learning_activities completed (pola statistics-page: lesson_id
--   dari metadata, cadangan reference_id hanya untuk reading).
--   Kursus tanpa pelajaran terbit tidak menghasilkan sertifikat.
--
-- Hemat database: sertifikat dihitung dari data yang sudah ada,
-- laporan orang tua hanya satu baris token kecil per tautan.
-- Privasi: laporan TIDAK PERNAH mengembalikan email/telepon/alamat/
-- sekolah; hanya ringkasan belajar pemilik tautan.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Sertifikat kursus milik pengguna yang sedang login.
-- ---------------------------------------------------------------------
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
  SELECT COALESCE(jsonb_agg(cert ORDER BY cert.completed_at DESC), '[]'::jsonb)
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

-- ---------------------------------------------------------------------
-- 2. Tautan laporan orang tua.
--    Siswa membuat token acak panjang di client; hanya pemilik yang
--    bisa melihat/membuat/mencabut tautannya (RLS). Orang tua tidak
--    mengakses tabel ini sama sekali, hanya lewat RPC di bawah.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.parent_report_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_parent_report_links_user
  ON public.parent_report_links (user_id)
  WHERE revoked_at IS NULL;

ALTER TABLE public.parent_report_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Siswa melihat tautan laporannya sendiri"
  ON public.parent_report_links;
CREATE POLICY "Siswa melihat tautan laporannya sendiri"
  ON public.parent_report_links
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Siswa membuat tautan laporannya sendiri"
  ON public.parent_report_links;
CREATE POLICY "Siswa membuat tautan laporannya sendiri"
  ON public.parent_report_links
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Siswa mencabut tautan laporannya sendiri"
  ON public.parent_report_links;
CREATE POLICY "Siswa mencabut tautan laporannya sendiri"
  ON public.parent_report_links
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON TABLE public.parent_report_links FROM PUBLIC;
REVOKE ALL ON TABLE public.parent_report_links FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.parent_report_links
  TO authenticated;

-- ---------------------------------------------------------------------
-- 3. Laporan orang tua lewat token, tanpa login.
--    Token tidak ditemukan / sudah dicabut / terlalu pendek -> NULL.
--    Isi hanya ringkasan belajar; tanpa data pribadi.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_parent_report(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_today date;
  v_result jsonb;
BEGIN
  IF p_token IS NULL OR length(btrim(p_token)) < 32 THEN
    RETURN NULL;
  END IF;

  SELECT user_id INTO v_user_id
  FROM public.parent_report_links
  WHERE token = btrim(p_token)
    AND revoked_at IS NULL;

  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Jakarta')::date;

  WITH profile AS (
    SELECT COALESCE(
             NULLIF(btrim(p.full_name), ''),
             NULLIF(btrim(p.name), ''),
             'Siswa GradeUp'
           ) AS display_name,
           p.avatar_url,
           COALESCE(p.level, 1) AS level,
           COALESCE(p.total_xp, 0) AS total_xp
    FROM public.profiles p
    WHERE p.id = v_user_id
  ),
  days AS (
    SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d
    FROM public.learning_activities
    WHERE user_id = v_user_id
      AND status = 'completed'
    UNION
    SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d
    FROM public.exam_attempts
    WHERE user_id = v_user_id
      AND status = 'completed'
  ),
  numbered AS (
    SELECT d,
           d - (row_number() OVER (ORDER BY d))::integer AS grp
    FROM days
  ),
  runs AS (
    SELECT count(*)::integer AS len, max(d) AS end_d
    FROM numbered
    GROUP BY grp
  ),
  completed_lessons AS (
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
    JOIN public.course_lessons cl ON cl.id::text = s.lesson_id
    GROUP BY s.lesson_id
  )
  SELECT jsonb_build_object(
    'display_name', (SELECT display_name FROM profile),
    'avatar_url', (SELECT avatar_url FROM profile),
    'level', (SELECT level FROM profile),
    'total_xp', (SELECT total_xp FROM profile),
    'current_streak', COALESCE((
      SELECT len FROM runs
      WHERE end_d = v_today OR end_d = v_today - 1
      ORDER BY end_d DESC
      LIMIT 1
    ), 0),
    'longest_streak', COALESCE((SELECT max(len) FROM runs), 0),
    'lessons_completed_total',
      (SELECT count(*)::integer FROM completed_lessons),
    'lessons_completed_7d', (
      SELECT count(*)::integer FROM completed_lessons
      WHERE (last_completed_at AT TIME ZONE 'Asia/Jakarta')::date
            > v_today - 7
    ),
    'exams_completed_7d', (
      SELECT count(*)::integer
      FROM public.exam_attempts ea
      WHERE ea.user_id = v_user_id
        AND ea.status = 'completed'
        AND (ea.created_at AT TIME ZONE 'Asia/Jakarta')::date
            > v_today - 7
    ),
    -- Rata-rata hanya dari ujian yang benar-benar dijawab
    -- (attempt 0 jawaban diabaikan, pola statistics-page).
    'exam_average_7d', (
      SELECT round(avg(ea.score))::integer
      FROM public.exam_attempts ea
      WHERE ea.user_id = v_user_id
        AND ea.status = 'completed'
        AND COALESCE(ea.correct_count, 0)
          + COALESCE(ea.wrong_count, 0) > 0
        AND (ea.created_at AT TIME ZONE 'Asia/Jakarta')::date
            > v_today - 7
    ),
    'recent_exams', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object(
                 'title', COALESCE(ep.title, 'Ujian'),
                 'score', ea.score,
                 'created_at', ea.created_at
               )
               ORDER BY ea.created_at DESC
             )
      FROM (
        SELECT *
        FROM public.exam_attempts
        WHERE user_id = v_user_id
          AND status = 'completed'
        ORDER BY created_at DESC
        LIMIT 5
      ) ea
      LEFT JOIN public.exam_packages ep ON ep.id = ea.exam_id
    ), '[]'::jsonb),
    'badges', COALESCE((
      SELECT jsonb_agg(b.title ORDER BY sa.earned_at)
      FROM public.student_achievements sa
      JOIN public.badges b ON b.id = sa.badge_id
      WHERE sa.user_id = v_user_id
    ), '[]'::jsonb),
    'last_activity_at', (
      SELECT max(ts) FROM (
        SELECT max(created_at) AS ts
        FROM public.learning_activities
        WHERE user_id = v_user_id AND status = 'completed'
        UNION ALL
        SELECT max(created_at)
        FROM public.exam_attempts
        WHERE user_id = v_user_id AND status = 'completed'
      ) t
    )
  )
  INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_parent_report(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_parent_report(text)
  TO anon, authenticated;

COMMIT;
