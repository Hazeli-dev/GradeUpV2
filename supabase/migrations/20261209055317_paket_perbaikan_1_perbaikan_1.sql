-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/paket-perbaikan-1/perbaikan-1.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Paket Perbaikan 1 — Badge, XP Game, Feed Aktivitas
-- Disiapkan 2026-12-09 untuk ditinjau pimpinan sebelum diterapkan.
-- JANGAN dijalankan tanpa peninjauan.
--
-- Isi:
--   1. Melonggarkan xp_transactions.lesson_id menjadi boleh NULL.
--      Alasan: kolom ini saat ini NOT NULL + FK ke course_lessons,
--      padahal XP badge dan XP game tidak terikat pelajaran mana pun.
--      Tanpa perubahan ini, insert XP badge/game pasti gagal.
--      Constraint unik (user_id, lesson_id, source) tetap berlaku untuk
--      XP pelajaran; baris dengan lesson_id NULL tidak saling bentrok.
--   2. Seed 5 badge yang dirujuk RPC check_and_unlock_achievements.
--   3. Perbaikan check_and_unlock_achievements: pelajaran selesai
--      dihitung dari learning_activities (bukan lesson_progress yang
--      tidak pernah ditulis), dan badge yang BARU terbuka memberi
--      xp_reward lewat xp_transactions (source 'badge').
--   4. RPC baru award_game_xp_secure untuk XP Matematika Kilat dan
--      Teka-Teki Silang, dihitung server, batas 100 XP/hari/game.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. XP non-pelajaran (badge/game) tidak punya lesson_id.
-- ---------------------------------------------------------------------
ALTER TABLE public.xp_transactions
  ALTER COLUMN lesson_id DROP NOT NULL;

-- ---------------------------------------------------------------------
-- 2. Seed badge. icon_name mengikuti yang dikenal UI Overview
--    (mengandung "book" -> ikon buku, "trophy" -> trofi, "zap" -> petir).
--    category mengandung "baca"/"ujian" juga dipakai UI untuk ikon.
-- ---------------------------------------------------------------------
INSERT INTO public.badges
  (id, title, description, icon_name, category, rarity, xp_reward, is_premium_only, required_value)
VALUES
  ('read_first',
   'Langkah Pertama',
   'Selesaikan materi pertamamu. Perjalanan hebat selalu dimulai dari satu langkah!',
   'book-open', 'Membaca Materi', 'common', 25, false, 1),
  ('read_master_10',
   'Pembaca Hebat',
   'Selesaikan 10 materi pelajaran. Kamu sudah jadi pembaca yang tekun!',
   'book-open', 'Membaca Materi', 'rare', 75, false, 10),
  ('exam_first',
   'Ujian Perdana',
   'Selesaikan ujian pertamamu. Berani mencoba adalah awal keberanian!',
   'trophy', 'Ujian', 'common', 25, false, 1),
  ('exam_warrior_10',
   'Pejuang Ujian',
   'Selesaikan 10 ujian. Semangat juangmu luar biasa, teruskan!',
   'trophy', 'Ujian', 'epic', 100, false, 10),
  ('perfect_score',
   'Sempurna!',
   'Raih nilai 100 pada sebuah ujian. Kerja kerasmu membuahkan hasil sempurna!',
   'zap', 'Ujian', 'legendary', 100, false, 100)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  icon_name = EXCLUDED.icon_name,
  category = EXCLUDED.category,
  rarity = EXCLUDED.rarity,
  xp_reward = EXCLUDED.xp_reward,
  is_premium_only = EXCLUDED.is_premium_only,
  required_value = EXCLUDED.required_value;

-- ---------------------------------------------------------------------
-- 3. Perbaikan pemeriksaan badge.
--    Pelajaran selesai = jumlah materi berbeda dari learning_activities
--    berstatus completed, meniru logika statistics-page.tsx:
--    lesson_id diambil dari metadata, cadangan reference_id hanya untuk
--    activity_type 'reading' (pada 'practice' reference_id adalah
--    assessment_id), dan harus benar-benar ada di course_lessons.
--    XP hanya diberikan untuk badge yang benar-benar baru terbuka.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_and_unlock_achievements()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_completed_lessons integer := 0;
  v_total_exams integer := 0;
  v_has_perfect_score boolean := false;
  v_inserted integer := 0;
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
         COALESCE(bool_or(ea.score = 100), false)
  INTO v_total_exams, v_has_perfect_score
  FROM public.exam_attempts ea
  WHERE ea.user_id = v_user_id
    AND ea.status = 'completed';

  WITH inserted AS (
    INSERT INTO public.student_achievements (user_id, badge_id)
    SELECT v_user_id, eligible.badge_id
    FROM (
      VALUES
        ('read_first'::varchar, v_completed_lessons >= 1),
        ('read_master_10'::varchar, v_completed_lessons >= 10),
        ('exam_first'::varchar, v_total_exams >= 1),
        ('exam_warrior_10'::varchar, v_total_exams >= 10),
        ('perfect_score'::varchar, v_has_perfect_score)
    ) AS eligible(badge_id, is_eligible)
    INNER JOIN public.badges b ON b.id = eligible.badge_id
    WHERE eligible.is_eligible IS TRUE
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
-- 4. XP game, dihitung server (klien tidak menentukan jumlah XP).
--    Matematika Kilat : XP = min(50, floor(skor / 10)) per ronde.
--    Teka-Teki Silang : Mudah 20 XP, Sedang 30 XP per penyelesaian.
--    Batas 100 XP per hari per game (hari menurut Asia/Jakarta);
--    pemberian dipotong agar tidak melewati batas, 0 bila sudah penuh.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.award_game_xp_secure(
  p_game text,
  p_score integer,
  p_difficulty text DEFAULT NULL
)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_source text;
  v_description text;
  v_computed integer := 0;
  v_earned_today integer := 0;
  v_award integer := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  IF p_game = 'matematika-kilat' THEN
    IF p_score IS NULL OR p_score < 0 OR p_score > 100000 THEN
      RAISE EXCEPTION 'Skor tidak valid.';
    END IF;
    v_computed := LEAST(50, p_score / 10);
    v_description := 'XP game Matematika Kilat';
  ELSIF p_game = 'teka-teki-silang' THEN
    IF p_difficulty = 'Mudah' THEN
      v_computed := 20;
    ELSIF p_difficulty = 'Sedang' THEN
      v_computed := 30;
    ELSE
      RETURN 0;
    END IF;
    v_description := 'XP game Teka-Teki Silang (' || p_difficulty || ')';
  ELSE
    RAISE EXCEPTION 'Game tidak dikenal.';
  END IF;

  IF v_computed <= 0 THEN
    RETURN 0;
  END IF;

  v_source := 'game:' || p_game;

  -- Kunci per pengguna+game agar dua permintaan bersamaan tidak
  -- sama-sama melewati batas harian.
  PERFORM pg_advisory_xact_lock(
    hashtext('gradeup_game_xp'),
    hashtext(v_user_id::text || ':' || p_game)
  );

  SELECT COALESCE(sum(amount), 0)::integer
  INTO v_earned_today
  FROM public.xp_transactions
  WHERE user_id = v_user_id
    AND source = v_source
    AND (created_at AT TIME ZONE 'Asia/Jakarta')::date
        = (now() AT TIME ZONE 'Asia/Jakarta')::date;

  v_award := LEAST(v_computed, GREATEST(0, 100 - v_earned_today));

  IF v_award <= 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO public.xp_transactions
    (user_id, lesson_id, amount, source, description)
  VALUES
    (v_user_id, NULL, v_award, v_source, v_description);

  RETURN v_award;
END;
$function$;

REVOKE ALL ON FUNCTION public.award_game_xp_secure(text, integer, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.award_game_xp_secure(text, integer, text)
  TO authenticated;

COMMIT;
