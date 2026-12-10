-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/streak-peringkat/streak-peringkat.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Streak Belajar + Papan Peringkat Musim
-- Disiapkan 2026-12-09 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan.
--
-- Tanpa tabel baru (hemat database Supabase Free):
--   1. get_learning_streak()  — streak dihitung dari riwayat yang
--      sudah ada: learning_activities selesai + exam_attempts selesai.
--   2. get_leaderboard(limit) — peringkat dari profiles.total_xp
--      (XP musim berjalan). Hanya nama tampil, avatar, XP, level yang
--      keluar; email/telepon/alamat/sekolah TIDAK pernah dikembalikan.
--   3. Index pendukung yang belum ada.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Streak belajar harian pengguna yang sedang login.
--    Hari belajar = tanggal Asia/Jakarta saat ada materi/latihan
--    selesai ATAU ujian selesai. Bila hari ini belum belajar tetapi
--    kemarin belajar, streak dianggap belum putus (today_done=false).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_learning_streak()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_today date;
  v_today_done boolean := false;
  v_current integer := 0;
  v_longest integer := 0;
  v_last_7 boolean[];
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Jakarta')::date;

  WITH days AS (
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
  )
  SELECT
    COALESCE((SELECT max(len) FROM runs), 0),
    COALESCE((
      SELECT len FROM runs
      WHERE end_d = v_today
         OR end_d = v_today - 1
      ORDER BY end_d DESC
      LIMIT 1
    ), 0),
    EXISTS (SELECT 1 FROM days WHERE d = v_today),
    (
      SELECT array_agg(
               EXISTS (SELECT 1 FROM days WHERE d = g.day::date)
               ORDER BY g.day
             )
      FROM generate_series(v_today - 6, v_today, interval '1 day') AS g(day)
    )
  INTO v_longest, v_current, v_today_done, v_last_7;

  RETURN jsonb_build_object(
    'current_streak', v_current,
    'longest_streak', v_longest,
    'today_done', v_today_done,
    'last_7_days', to_jsonb(v_last_7)
  );
END;
$function$;

-- ---------------------------------------------------------------------
-- 2. Papan peringkat musim.
--    Hanya siswa (role='student'), urut XP musim lalu XP sepanjang
--    masa lalu nama. Peringkat pemanggil selalu dikembalikan di "me"
--    walau berada di luar daftar yang diminta.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_limit integer DEFAULT 50
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_limit integer;
  v_season jsonb;
  v_entries jsonb;
  v_me jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  v_limit := LEAST(100, GREATEST(1, COALESCE(p_limit, 50)));

  SELECT value INTO v_season
  FROM public.system_settings
  WHERE key = 'season_config';

  WITH ranked AS (
    SELECT
      p.id,
      COALESCE(
        NULLIF(btrim(p.full_name), ''),
        NULLIF(btrim(p.name), ''),
        'Siswa GradeUp'
      ) AS display_name,
      p.avatar_url,
      COALESCE(p.total_xp, 0) AS total_xp,
      COALESCE(p.level, 1) AS level,
      row_number() OVER (
        ORDER BY COALESCE(p.total_xp, 0) DESC,
                 COALESCE(p.all_time_xp, 0) DESC,
                 COALESCE(
                   NULLIF(btrim(p.full_name), ''),
                   NULLIF(btrim(p.name), ''),
                   'Siswa GradeUp'
                 ) ASC
      ) AS rank
    FROM public.profiles p
    WHERE p.role = 'student'
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object(
                 'rank', r.rank,
                 'display_name', r.display_name,
                 'avatar_url', r.avatar_url,
                 'total_xp', r.total_xp,
                 'level', r.level,
                 'is_me', r.id = v_user_id
               )
               ORDER BY r.rank
             )
      FROM (SELECT * FROM ranked ORDER BY rank LIMIT v_limit) r
    ), '[]'::jsonb),
    (
      SELECT jsonb_build_object(
               'rank', r.rank,
               'total_xp', r.total_xp
             )
      FROM ranked r
      WHERE r.id = v_user_id
    )
  INTO v_entries, v_me;

  RETURN jsonb_build_object(
    'season_name', v_season ->> 'season_name',
    'reset_at', v_season ->> 'reset_at',
    'entries', v_entries,
    'me', v_me
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_learning_streak() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_learning_streak() TO authenticated;

REVOKE ALL ON FUNCTION public.get_leaderboard(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(integer) TO authenticated;

-- ---------------------------------------------------------------------
-- 3. Index pendukung yang belum ada.
--    learning_activities(user_id, created_at) sudah ada
--    (idx_learning_activities_user_date), jadi tidak dibuat ulang.
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_created
  ON public.exam_attempts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_student_xp
  ON public.profiles (role, total_xp DESC, all_time_xp DESC);

COMMIT;
