-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/token-laporan/token-laporan.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- GradeUp: kedaluwarsa token laporan orang tua (90 hari).
-- Terapkan SEBELUM merge PR frontend-nya.
--
-- - Tautan baru berlaku 90 hari sejak dibuat (default + trigger server,
--   siswa tidak bisa memperpanjang sendiri lewat API).
-- - Tautan lama yang sudah ada diberi masa berlaku 90 hari sejak SQL
--   ini diterapkan, jadi tautan yang sedang dipakai orang tua tidak
--   langsung mati.
-- - get_parent_report menolak token kedaluwarsa dengan pesan jujur
--   {"error":"expired", ...}; halaman publik menampilkannya.
-- - Daftar tautan aktif admin hanya menghitung yang belum kedaluwarsa.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Kolom expires_at + backfill tautan lama + default tautan baru.
-- ---------------------------------------------------------------------
ALTER TABLE public.parent_report_links
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

UPDATE public.parent_report_links
SET expires_at = now() + interval '90 days'
WHERE expires_at IS NULL;

ALTER TABLE public.parent_report_links
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '90 days'),
  ALTER COLUMN expires_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_parent_report_links_active
  ON public.parent_report_links (expires_at)
  WHERE revoked_at IS NULL;

-- ---------------------------------------------------------------------
-- 2. Penegakan server: expires_at selalu 90 hari sejak dibuat dan
--    tidak bisa diubah sesudahnya (siswa hanya boleh mencabut).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.parent_report_links_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.expires_at := now() + interval '90 days';
  ELSE
    NEW.expires_at := OLD.expires_at;
    NEW.created_at := OLD.created_at;
    NEW.token := OLD.token;
    NEW.user_id := OLD.user_id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.parent_report_links_guard()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_parent_report_links_guard
  ON public.parent_report_links;
CREATE TRIGGER trg_parent_report_links_guard
  BEFORE INSERT OR UPDATE ON public.parent_report_links
  FOR EACH ROW
  EXECUTE FUNCTION public.parent_report_links_guard();

-- ---------------------------------------------------------------------
-- 3. get_parent_report: tolak token kedaluwarsa dengan pesan jujur.
--    Isi laporan persis seperti semula, ditambah expires_at.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_parent_report(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_expires_at timestamptz;
  v_today date;
  v_result jsonb;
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
    'expires_at', v_expires_at,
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

-- ---------------------------------------------------------------------
-- 4. get_admin_gamification: daftar + total tautan aktif hanya yang
--    belum kedaluwarsa, dan membawa expires_at. Isi lain persis
--    seperti versi badge musiman.
-- ---------------------------------------------------------------------
create or replace function public.get_admin_gamification()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_badges jsonb;
  v_leaderboard jsonb;
  v_season jsonb;
  v_links jsonb;
  v_links_total integer;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat gamifikasi.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id,
           'title', b.title,
           'description', b.description,
           'icon_name', b.icon_name,
           'category', b.category,
           'rarity', b.rarity,
           'xp_reward', b.xp_reward,
           'required_value', b.required_value,
           'is_seasonal', b.is_seasonal,
           'is_active', b.is_active,
           'requirement_type', b.requirement_type,
           'starts_at', b.starts_at,
           'ends_at', b.ends_at,
           'recipient_count', coalesce(cnt.total, 0),
           'last_recipient_name', last_r.display_name,
           'last_recipient_at', last_r.earned_at
         ) order by b.is_seasonal desc, b.ends_at nulls last,
                    coalesce(cnt.total, 0) desc, b.title), '[]'::jsonb)
    into v_badges
  from public.badges b
  left join (
    select badge_id, count(*)::integer as total
    from public.student_achievements
    group by badge_id
  ) cnt on cnt.badge_id = b.id
  left join lateral (
    select coalesce(nullif(btrim(p.full_name), ''),
                    nullif(btrim(p.name), ''), p.email, '(tanpa nama)')
             as display_name,
           sa.earned_at
    from public.student_achievements sa
    join public.profiles p on p.id = sa.user_id
    where sa.badge_id = b.id
    order by sa.earned_at desc
    limit 1
  ) last_r on true;

  select value into v_season
  from public.system_settings
  where key = 'season_config';

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rank,
           'display_name', r.display_name,
           'email', r.email,
           'avatar_url', r.avatar_url,
           'total_xp', r.total_xp,
           'level', r.level
         ) order by r.rank), '[]'::jsonb)
    into v_leaderboard
  from (
    select p.email, p.avatar_url,
           coalesce(nullif(btrim(p.full_name), ''),
                    nullif(btrim(p.name), ''), 'Siswa GradeUp')
             as display_name,
           coalesce(p.total_xp, 0) as total_xp,
           coalesce(p.level, 1) as level,
           row_number() over (
             order by coalesce(p.total_xp, 0) desc,
                      coalesce(p.all_time_xp, 0) desc,
                      coalesce(nullif(btrim(p.full_name), ''),
                               nullif(btrim(p.name), ''), 'Siswa GradeUp') asc
           ) as rank
    from public.profiles p
    where p.role = 'student'
    order by rank
    limit 50
  ) r;

  select count(*)::integer into v_links_total
  from public.parent_report_links
  where revoked_at is null
    and expires_at > now();

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id,
           'student_name', coalesce(nullif(btrim(p.full_name), ''),
                                    nullif(btrim(p.name), ''),
                                    p.email, '(tanpa nama)'),
           'student_email', p.email,
           'created_at', l.created_at,
           'expires_at', l.expires_at,
           'token_prefix', left(l.token, 6) || '…',
           'last_accessed_at', null
         ) order by l.created_at desc), '[]'::jsonb)
    into v_links
  from (
    select * from public.parent_report_links
    where revoked_at is null
      and expires_at > now()
    order by created_at desc
    limit 100
  ) l
  join public.profiles p on p.id = l.user_id;

  return jsonb_build_object(
    'badges', v_badges,
    'season_name', v_season ->> 'season_name',
    'season_reset_at', v_season ->> 'reset_at',
    'leaderboard', v_leaderboard,
    'parent_links', v_links,
    'parent_links_total', v_links_total
  );
end;
$$;

revoke all on function public.get_admin_gamification() from public, anon;
grant execute on function public.get_admin_gamification() to authenticated;

COMMIT;
