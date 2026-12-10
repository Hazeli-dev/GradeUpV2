-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/badge-musiman/badge-musiman.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Badge Musiman yang Dikelola Admin — GradeUp
-- Disiapkan 2026-12-10 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan pimpinan.
--
-- Hemat database Supabase Free: TIDAK ada tabel baru. Badge musiman
-- memakai tabel badges + student_achievements + xp_transactions yang
-- sudah ada; hanya 5 kolom kecil ditambahkan ke badges.
--   is_seasonal      : penanda badge musiman (badge tetap = false)
--   is_active        : admin bisa menonaktifkan tanpa menghapus
--   requirement_type : 'lessons' | 'exams' | 'streak'
--   starts_at/ends_at: periode aktif (tanggal Asia/Jakarta, inklusif)
-- Syarat memakai required_value yang sudah ada sebagai target.
-- Progres dihitung dari data yang sudah ada (learning_activities +
-- exam_attempts) di dalam periode; tidak ada tabel riwayat baru.
-- XP diberikan sekali lewat student_achievements (unik per siswa+badge).
-- Badge musiman yang periodenya lewat: tetap jadi koleksi bila sudah
-- terbuka, tidak bisa dibuka lagi (check hanya membuka yang aktif
-- dan sedang dalam periode).
-- Idempoten, aman dijalankan ulang.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Kolom badge musiman
-- ---------------------------------------------------------------------
ALTER TABLE public.badges
  ADD COLUMN IF NOT EXISTS is_seasonal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS requirement_type text,
  ADD COLUMN IF NOT EXISTS starts_at date,
  ADD COLUMN IF NOT EXISTS ends_at date;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'badges_requirement_type_check'
      AND conrelid = 'public.badges'::regclass
  ) THEN
    ALTER TABLE public.badges
      ADD CONSTRAINT badges_requirement_type_check
      CHECK (requirement_type IS NULL
             OR requirement_type IN ('lessons', 'exams', 'streak'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'badges_seasonal_period_check'
      AND conrelid = 'public.badges'::regclass
  ) THEN
    ALTER TABLE public.badges
      ADD CONSTRAINT badges_seasonal_period_check
      CHECK (
        (is_seasonal IS FALSE)
        OR (requirement_type IS NOT NULL
            AND starts_at IS NOT NULL
            AND ends_at IS NOT NULL
            AND ends_at >= starts_at)
      );
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 2. Hitung progres satu badge musiman untuk satu siswa.
--    Definisi sama dengan badge tetap:
--    lessons = materi berbeda selesai (learning_activities completed,
--              lesson_id dari metadata / reference_id reading, harus
--              ada di course_lessons) dalam periode.
--    exams   = exam_attempts completed dalam periode.
--    streak  = rentetan hari belajar terpanjang (materi/ujian selesai,
--              tanggal Asia/Jakarta) yang terpotong di dalam periode.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seasonal_badge_progress(
  p_user_id uuid,
  p_requirement_type text,
  p_starts_at date,
  p_ends_at date
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF p_requirement_type = 'lessons' THEN
    SELECT count(DISTINCT s.lesson_id)::integer
    INTO v_count
    FROM (
      SELECT COALESCE(
               NULLIF(btrim(la.metadata ->> 'lesson_id'), ''),
               CASE
                 WHEN la.activity_type = 'reading'
                   THEN la.reference_id::text
               END
             ) AS lesson_id
      FROM public.learning_activities la
      WHERE la.user_id = p_user_id
        AND la.status = 'completed'
        AND (la.created_at AT TIME ZONE 'Asia/Jakarta')::date
            BETWEEN p_starts_at AND p_ends_at
    ) s
    JOIN public.course_lessons cl
      ON cl.id::text = s.lesson_id;

  ELSIF p_requirement_type = 'exams' THEN
    SELECT count(*)::integer
    INTO v_count
    FROM public.exam_attempts ea
    WHERE ea.user_id = p_user_id
      AND ea.status = 'completed'
      AND (ea.created_at AT TIME ZONE 'Asia/Jakarta')::date
          BETWEEN p_starts_at AND p_ends_at;

  ELSIF p_requirement_type = 'streak' THEN
    WITH days AS (
      SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d
      FROM public.learning_activities
      WHERE user_id = p_user_id
        AND status = 'completed'
        AND (created_at AT TIME ZONE 'Asia/Jakarta')::date
            BETWEEN p_starts_at AND p_ends_at
      UNION
      SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d
      FROM public.exam_attempts
      WHERE user_id = p_user_id
        AND status = 'completed'
        AND (created_at AT TIME ZONE 'Asia/Jakarta')::date
            BETWEEN p_starts_at AND p_ends_at
    ),
    numbered AS (
      SELECT d,
             d - (row_number() OVER (ORDER BY d))::integer AS grp
      FROM days
    )
    SELECT COALESCE(max(len), 0)
    INTO v_count
    FROM (
      SELECT count(*)::integer AS len
      FROM numbered
      GROUP BY grp
    ) runs;
  END IF;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.seasonal_badge_progress(uuid, text, date, date)
  FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. check_and_unlock_achievements: badge tetap (definisi persis sama
--    seperti PR #35) + badge musiman aktif yang sedang dalam periode.
--    XP hanya untuk badge yang benar-benar baru terbuka (sekali).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_and_unlock_achievements()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_today date;
  v_completed_lessons integer := 0;
  v_total_exams integer := 0;
  v_has_perfect_score boolean := false;
  v_inserted integer := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Jakarta')::date;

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
         COALESCE(bool_or(ea.score = 100), false)
  INTO v_total_exams, v_has_perfect_score
  FROM public.exam_attempts ea
  WHERE ea.user_id = v_user_id
    AND ea.status = 'completed';

  WITH eligible AS (
    SELECT e.badge_id
    FROM (
      VALUES
        ('read_first'::varchar, v_completed_lessons >= 1),
        ('read_master_10'::varchar, v_completed_lessons >= 10),
        ('exam_first'::varchar, v_total_exams >= 1),
        ('exam_warrior_10'::varchar, v_total_exams >= 10),
        ('perfect_score'::varchar, v_has_perfect_score)
    ) AS e(badge_id, is_eligible)
    WHERE e.is_eligible IS TRUE
    UNION
    -- Badge musiman: hanya yang aktif dan sedang dalam periode.
    -- Periode lewat / nonaktif tidak pernah membuka badge baru.
    SELECT b.id
    FROM public.badges b
    WHERE b.is_seasonal IS TRUE
      AND b.is_active IS TRUE
      AND v_today BETWEEN b.starts_at AND b.ends_at
      AND public.seasonal_badge_progress(
            v_user_id, b.requirement_type, b.starts_at, b.ends_at
          ) >= GREATEST(1, b.required_value)
  ),
  inserted AS (
    INSERT INTO public.student_achievements (user_id, badge_id)
    SELECT v_user_id, eligible.badge_id
    FROM eligible
    INNER JOIN public.badges b ON b.id = eligible.badge_id
    ON CONFLICT (user_id, badge_id) DO NOTHING
    RETURNING badge_id
  ),
  xp AS (
    INSERT INTO public.xp_transactions
      (user_id, lesson_id, amount, source, description)
    SELECT v_user_id, NULL, b.xp_reward, 'badge',
           'Badge terbuka: ' || b.title
    FROM inserted i
    JOIN public.badges b ON b.id = i.badge_id
    WHERE b.xp_reward > 0
    RETURNING id
  )
  SELECT count(*)::integer INTO v_inserted FROM inserted;

  RETURN v_inserted;
END;
$function$;

-- ---------------------------------------------------------------------
-- 4. Progres badge musiman siswa yang sedang login.
--    Tampil: badge musiman aktif yang sedang dalam periode, DITAMBAH
--    badge musiman yang sudah terbuka (koleksi, walau periode lewat
--    atau dinonaktifkan admin sesudahnya).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_seasonal_badges()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_today date;
  v_result jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Jakarta')::date;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', b.id,
           'title', b.title,
           'description', b.description,
           'icon_name', b.icon_name,
           'category', b.category,
           'rarity', b.rarity,
           'xp_reward', b.xp_reward,
           'required_value', b.required_value,
           'requirement_type', b.requirement_type,
           'starts_at', b.starts_at,
           'ends_at', b.ends_at,
           'is_active', b.is_active,
           'is_unlocked', sa.badge_id IS NOT NULL,
           'earned_at', sa.earned_at,
           'current', public.seasonal_badge_progress(
                        v_user_id, b.requirement_type,
                        b.starts_at, b.ends_at),
           'status', CASE
                       WHEN sa.badge_id IS NOT NULL THEN 'unlocked'
                       WHEN v_today > b.ends_at THEN 'ended'
                       WHEN v_today < b.starts_at THEN 'upcoming'
                       ELSE 'active'
                     END
         ) ORDER BY b.ends_at, b.title), '[]'::jsonb)
    INTO v_result
  FROM public.badges b
  LEFT JOIN public.student_achievements sa
    ON sa.badge_id = b.id AND sa.user_id = v_user_id
  WHERE b.is_seasonal IS TRUE
    AND (
      sa.badge_id IS NOT NULL
      OR (b.is_active IS TRUE AND v_today BETWEEN b.starts_at AND b.ends_at)
    );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_seasonal_badges()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_seasonal_badges()
  TO authenticated;

-- ---------------------------------------------------------------------
-- 5. Admin: buat / ubah badge musiman (p_id null = buat baru).
--    Badge tetap tidak bisa diubah lewat RPC ini.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_upsert_seasonal_badge(
  p_id text,
  p_title text,
  p_description text,
  p_icon_name text,
  p_rarity text,
  p_xp_reward integer,
  p_requirement_type text,
  p_required_value integer,
  p_starts_at date,
  p_ends_at date,
  p_is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id text;
  v_slug text;
BEGIN
  IF NOT public.is_gradeup_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang boleh mengelola badge musiman.';
  END IF;

  IF p_title IS NULL OR length(btrim(p_title)) < 3
     OR length(btrim(p_title)) > 80 THEN
    RAISE EXCEPTION 'Nama badge harus 3-80 karakter.';
  END IF;
  IF p_description IS NULL OR length(btrim(p_description)) < 3
     OR length(btrim(p_description)) > 300 THEN
    RAISE EXCEPTION 'Deskripsi badge harus 3-300 karakter.';
  END IF;
  IF p_icon_name NOT IN ('trophy', 'medal', 'award', 'zap', 'book-open',
                         'flame', 'star', 'calendar', 'sparkles',
                         'target', 'crown', 'gift', 'snowflake') THEN
    RAISE EXCEPTION 'Ikon badge tidak dikenal.';
  END IF;
  IF p_rarity NOT IN ('common', 'rare', 'epic', 'legendary') THEN
    RAISE EXCEPTION 'Kelangkaan badge tidak dikenal.';
  END IF;
  IF p_xp_reward IS NULL OR p_xp_reward < 0 OR p_xp_reward > 500 THEN
    RAISE EXCEPTION 'Hadiah XP harus 0-500.';
  END IF;
  IF p_requirement_type NOT IN ('lessons', 'exams', 'streak') THEN
    RAISE EXCEPTION 'Jenis syarat badge tidak dikenal.';
  END IF;
  IF p_required_value IS NULL OR p_required_value < 1
     OR p_required_value > 1000 THEN
    RAISE EXCEPTION 'Target syarat harus 1-1000.';
  END IF;
  IF p_starts_at IS NULL OR p_ends_at IS NULL
     OR p_ends_at < p_starts_at THEN
    RAISE EXCEPTION 'Periode badge tidak valid: tanggal selesai harus sesudah tanggal mulai.';
  END IF;
  IF p_ends_at - p_starts_at > 366 THEN
    RAISE EXCEPTION 'Periode badge maksimal 366 hari.';
  END IF;

  IF p_id IS NULL OR btrim(p_id) = '' THEN
    v_slug := regexp_replace(lower(btrim(p_title)), '[^a-z0-9]+', '_', 'g');
    v_slug := btrim(v_slug, '_');
    IF v_slug = '' THEN
      v_slug := 'musiman';
    END IF;
    v_id := 'seasonal_' || left(v_slug, 40) || '_'
            || substr(md5(random()::text || clock_timestamp()::text), 1, 6);

    INSERT INTO public.badges
      (id, title, description, icon_name, category, rarity, xp_reward,
       is_premium_only, required_value,
       is_seasonal, is_active, requirement_type, starts_at, ends_at)
    VALUES
      (v_id, btrim(p_title), btrim(p_description), p_icon_name,
       'Musiman', p_rarity, p_xp_reward, false, p_required_value,
       true, COALESCE(p_is_active, true), p_requirement_type,
       p_starts_at, p_ends_at);
  ELSE
    v_id := btrim(p_id);
    UPDATE public.badges
       SET title = btrim(p_title),
           description = btrim(p_description),
           icon_name = p_icon_name,
           category = 'Musiman',
           rarity = p_rarity,
           xp_reward = p_xp_reward,
           required_value = p_required_value,
           is_active = COALESCE(p_is_active, is_active),
           requirement_type = p_requirement_type,
           starts_at = p_starts_at,
           ends_at = p_ends_at
     WHERE id = v_id
       AND is_seasonal IS TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Badge musiman tidak ditemukan.';
    END IF;
  END IF;

  PERFORM public.admin_audit_write(
    CASE WHEN p_id IS NULL OR btrim(p_id) = ''
         THEN 'buat_badge_musiman' ELSE 'ubah_badge_musiman' END,
    btrim(p_title),
    jsonb_build_object(
      'badge_id', v_id,
      'requirement_type', p_requirement_type,
      'required_value', p_required_value,
      'xp_reward', p_xp_reward,
      'starts_at', p_starts_at,
      'ends_at', p_ends_at,
      'is_active', COALESCE(p_is_active, true)
    )
  );

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_seasonal_badge(
  text, text, text, text, text, integer, text, integer, date, date, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_seasonal_badge(
  text, text, text, text, text, integer, text, integer, date, date, boolean)
  TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Admin: aktif / nonaktifkan badge musiman tanpa menghapusnya.
--    Koleksi siswa yang sudah membuka tetap utuh.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_seasonal_badge_active(
  p_id text,
  p_is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_title text;
BEGIN
  IF NOT public.is_gradeup_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang boleh mengelola badge musiman.';
  END IF;

  UPDATE public.badges
     SET is_active = COALESCE(p_is_active, is_active)
   WHERE id = p_id
     AND is_seasonal IS TRUE
  RETURNING title INTO v_title;

  IF v_title IS NULL THEN
    RAISE EXCEPTION 'Badge musiman tidak ditemukan.';
  END IF;

  PERFORM public.admin_audit_write(
    CASE WHEN p_is_active THEN 'aktifkan_badge_musiman'
         ELSE 'nonaktifkan_badge_musiman' END,
    v_title,
    jsonb_build_object('badge_id', p_id, 'is_active', p_is_active)
  );

  RETURN jsonb_build_object('ok', true, 'id', p_id,
                            'is_active', p_is_active);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_seasonal_badge_active(text, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_seasonal_badge_active(text, boolean)
  TO authenticated;

-- ---------------------------------------------------------------------
-- 7. get_admin_gamification diperluas: badge membawa kolom musiman
--    agar form admin bisa mengubahnya. Isi lain persis seperti semula.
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
  where revoked_at is null;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id,
           'student_name', coalesce(nullif(btrim(p.full_name), ''),
                                    nullif(btrim(p.name), ''),
                                    p.email, '(tanpa nama)'),
           'student_email', p.email,
           'created_at', l.created_at,
           'token_prefix', left(l.token, 6) || '…',
           'last_accessed_at', null
         ) order by l.created_at desc), '[]'::jsonb)
    into v_links
  from (
    select * from public.parent_report_links
    where revoked_at is null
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
