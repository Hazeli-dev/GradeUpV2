-- =====================================================================
-- Pratinjau Laporan Orang Tua untuk admin (30 Des 2026)
-- Perintah pemilik: tombol "Pratinjau Laporan Orang Tua" di dialog
-- detail siswa, admin melihat persis tampilan orang tua tanpa token.
--
-- - Perhitungan isi laporan dipindah ke parent_report_payload() agar
--   halaman publik dan pratinjau admin memakai angka yang sama persis.
-- - get_parent_report(token): perilaku tidak berubah (token tidak
--   valid -> NULL, kedaluwarsa -> error expired, selain itu payload).
-- - get_admin_parent_report_preview(user_id): hanya admin
--   (is_gradeup_admin), tanpa token; token utuh tidak pernah keluar.
--   expires_at diambil dari tautan aktif siswa bila ada.
-- - Hemat database: tidak ada tabel/kolom baru, satu RPC baca saja.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.parent_report_payload(
  p_user_id uuid,
  p_expires_at timestamptz
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_today date;
  v_result jsonb;
BEGIN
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
    WHERE p.id = p_user_id
  ),
  days AS (
    SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d
    FROM public.learning_activities
    WHERE user_id = p_user_id
      AND status = 'completed'
    UNION
    SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d
    FROM public.exam_attempts
    WHERE user_id = p_user_id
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
      WHERE la.user_id = p_user_id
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
      WHERE ea.user_id = p_user_id
        AND ea.status = 'completed'
        AND (ea.created_at AT TIME ZONE 'Asia/Jakarta')::date
            > v_today - 7
    ),
    -- Rata-rata hanya dari ujian yang benar-benar dijawab
    -- (attempt 0 jawaban diabaikan, pola statistics-page).
    'exam_average_7d', (
      SELECT round(avg(ea.score))::integer
      FROM public.exam_attempts ea
      WHERE ea.user_id = p_user_id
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
        WHERE user_id = p_user_id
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
      WHERE sa.user_id = p_user_id
    ), '[]'::jsonb),
    'expires_at', p_expires_at,
    'last_activity_at', (
      SELECT max(ts) FROM (
        SELECT max(created_at) AS ts
        FROM public.learning_activities
        WHERE user_id = p_user_id AND status = 'completed'
        UNION ALL
        SELECT max(created_at)
        FROM public.exam_attempts
        WHERE user_id = p_user_id AND status = 'completed'
      ) t
    )
  )
  INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.parent_report_payload(uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_parent_report(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_expires_at timestamptz;
BEGIN
  IF p_token IS NULL OR length(btrim(p_token)) < 32 THEN
    RETURN NULL;
  END IF;

  SELECT user_id, expires_at INTO v_user_id, v_expires_at
  FROM public.parent_report_links
  WHERE token = btrim(p_token)
    AND revoked_at IS NULL;

  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= now() THEN
    RETURN jsonb_build_object(
      'error', 'expired',
      'message',
        'Tautan laporan ini sudah kedaluwarsa. '
        || 'Minta anak Anda membuat tautan laporan baru dari menu '
        || 'Pengaturan di akun GradeUp-nya.',
      'expires_at', v_expires_at
    );
  END IF;

  RETURN public.parent_report_payload(v_user_id, v_expires_at);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_parent_report(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_parent_report(text)
  TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_admin_parent_report_preview(
  p_user_id uuid
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_expires_at timestamptz;
BEGIN
  IF NOT public.is_gradeup_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang boleh melihat pratinjau laporan orang tua.';
  END IF;

  IF p_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_user_id
  ) THEN
    RETURN NULL;
  END IF;

  SELECT expires_at INTO v_expires_at
  FROM public.parent_report_links
  WHERE user_id = p_user_id
    AND revoked_at IS NULL
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;

  RETURN public.parent_report_payload(p_user_id, v_expires_at);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_admin_parent_report_preview(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_parent_report_preview(uuid)
  TO authenticated;

COMMIT;
