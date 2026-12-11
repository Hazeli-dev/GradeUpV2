-- ======================================================================
-- Jenis soal kompleks TKA — Pilihan Ganda Kompleks Benar/Salah &
-- Pilihan Ganda Kompleks Jawaban Ganda (model OneDumind).
-- Repo: Hazeli-dev/GradeUpV2 | PR: feature/soal-kompleks-tka
-- Tanggal: 2026-12-11
--
-- PENTING — URUTAN TERAP:
--   1. Terapkan migrasi ini ke database (Supabase) DULU.
--   2. Baru merge/deploy kode aplikasi dari PR yang sama.
--   Kode baru mengirim kolom question_type/level/indicator/statements/
--   correct_answers; bila kode naik sebelum migrasi, insert/update
--   soal dari admin & impor Excel akan gagal (kolom belum ada).
--   Sebaliknya migrasi ini AMAN diterapkan sebelum kode naik: semua
--   perubahan aditif, soal lama (14.105 baris) tetap
--   question_type='pilihan_ganda', level NULL, dan RPC lama tetap
--   menilai jawaban A–D persis seperti sebelumnya.
--
-- KEPUTUSAN PENILAIAN (all-or-nothing):
--   Satu soal kompleks dihitung BENAR hanya bila SELURUH jawabannya
--   benar: 3/3 pernyataan Benar/Salah benar, atau himpunan pilihan
--   Jawaban Ganda persis sama dengan kunci. Rumus skor ujian lama
--   (benar/total x 100, satu soal = satu poin) tidak berubah.
--   Skor parsial per pernyataan HANYA tampil sebagai info di kuis
--   latihan klien (gradeQuestion di src/utils/complex-questions.ts),
--   tidak masuk correct_count/score ujian.
-- ======================================================================

-- ----------------------------------------------------------------------
-- 1. Kolom baru di public.questions (aditif; soal lama tidak berubah)
-- ----------------------------------------------------------------------
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS question_type text NOT NULL DEFAULT 'pilihan_ganda';

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS level smallint;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS indicator text;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS statements jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS correct_answers jsonb;

ALTER TABLE public.questions
  ADD CONSTRAINT questions_question_type_check
  CHECK (question_type IN ('pilihan_ganda', 'kompleks_benar_salah', 'kompleks_jawaban_ganda'));

ALTER TABLE public.questions
  ADD CONSTRAINT questions_level_check
  CHECK (level IS NULL OR (level BETWEEN 1 AND 5));

-- Benar/Salah: tepat 3 pernyataan.
ALTER TABLE public.questions
  ADD CONSTRAINT questions_statements_by_type_check
  CHECK (
    question_type <> 'kompleks_benar_salah'
    OR (jsonb_typeof(statements) = 'array' AND jsonb_array_length(statements) = 3)
  );

-- Benar/Salah: kunci 3 nilai sejajar pernyataan.
ALTER TABLE public.questions
  ADD CONSTRAINT questions_bs_keys_check
  CHECK (
    question_type <> 'kompleks_benar_salah'
    OR (correct_answers IS NOT NULL
        AND jsonb_typeof(correct_answers) = 'array'
        AND jsonb_array_length(correct_answers) = 3)
  );

-- Jawaban Ganda: minimal 2 jawaban benar.
ALTER TABLE public.questions
  ADD CONSTRAINT questions_multi_keys_check
  CHECK (
    question_type <> 'kompleks_jawaban_ganda'
    OR (correct_answers IS NOT NULL
        AND jsonb_typeof(correct_answers) = 'array'
        AND jsonb_array_length(correct_answers) >= 2)
  );

CREATE INDEX IF NOT EXISTS idx_questions_question_type
  ON public.questions (question_type);

CREATE INDEX IF NOT EXISTS idx_questions_level
  ON public.questions (level);

COMMENT ON COLUMN public.questions.question_type IS
  'Jenis soal: pilihan_ganda (lama), kompleks_benar_salah (3 pernyataan Benar/Salah), kompleks_jawaban_ganda (checkbox, pilih semua yang benar).';
COMMENT ON COLUMN public.questions.level IS
  'Level TKA 1-5 (OneDumind). NULL = belum diisi (soal lama).';
COMMENT ON COLUMN public.questions.indicator IS
  'Indikator kompetensi soal, mis. "Menentukan pecahan senilai".';
COMMENT ON COLUMN public.questions.statements IS
  'Benar/Salah: [{id:"1",text:"..."}, ...] tepat 3 pernyataan. Kosong untuk jenis lain.';
COMMENT ON COLUMN public.questions.correct_answers IS
  'Kunci terstruktur. Benar/Salah: ["Benar","Salah","Benar"] sejajar statements. Jawaban Ganda: ["A","C"] (himpunan). NULL untuk Pilihan Ganda. Kolom correct_answer tetap diisi kunci kanonis ("B,S,B" / "A,C") untuk ekspor lama.';

-- ----------------------------------------------------------------------
-- 2. Penilai & validator bersama (dipakai submit & simpan-progres)
--    grade_complex_answer: boolean (NULL = belum dijawab / belum lengkap)
--    is_valid_complex_answer: boolean (format jawaban sah untuk jenisnya)
-- ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_valid_complex_answer(p_question jsonb, p_answer jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $function$
DECLARE
  v_type text := COALESCE(p_question->>'question_type', 'pilihan_ganda');
  v_statements jsonb := COALESCE(p_question->'statements', '[]'::jsonb);
  v_value text;
  v_count integer;
  v_distinct integer;
BEGIN
  IF p_answer IS NULL OR p_answer = 'null'::jsonb THEN
    RETURN true; -- tidak dijawab: ditangani pemanggil sebagai belum dijawab
  END IF;

  IF v_type = 'kompleks_benar_salah' THEN
    IF pg_catalog.jsonb_typeof(p_answer) <> 'array' THEN RETURN false; END IF;
    IF pg_catalog.jsonb_array_length(p_answer) <> pg_catalog.jsonb_array_length(v_statements) THEN RETURN false; END IF;
    -- Elemen null diizinkan (progres sebagian saat menyimpan); elemen
    -- terisi harus Benar/Salah. Submit menilai null sebagai belum dijawab.
    RETURN NOT EXISTS (
      SELECT 1 FROM pg_catalog.jsonb_array_elements(p_answer) AS e(value)
      WHERE e.value IS NOT NULL AND e.value <> 'null'::jsonb
        AND e.value #>> '{}' NOT IN ('Benar', 'Salah')
    );

  ELSIF v_type = 'kompleks_jawaban_ganda' THEN
    IF pg_catalog.jsonb_typeof(p_answer) <> 'array' THEN RETURN false; END IF;
    IF pg_catalog.jsonb_array_length(p_answer) < 1 THEN RETURN false; END IF;
    SELECT count(*), count(DISTINCT pg_catalog.upper(pg_catalog.btrim(e.value #>> '{}')))
      INTO v_count, v_distinct
      FROM pg_catalog.jsonb_array_elements(p_answer) AS e(value);
    IF v_count <> v_distinct THEN RETURN false; END IF; -- duplikat
    RETURN NOT EXISTS (
      SELECT 1 FROM pg_catalog.jsonb_array_elements(p_answer) AS e(value)
      WHERE NOT EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_array_elements(p_question->'options') AS opt(value)
        WHERE pg_catalog.upper(opt.value->>'id') = pg_catalog.upper(pg_catalog.btrim(e.value #>> '{}'))
      )
    );

  ELSE -- pilihan_ganda (perilaku lama, tidak berubah)
    IF pg_catalog.jsonb_typeof(p_answer) <> 'string' THEN RETURN false; END IF;
    v_value := pg_catalog.upper(pg_catalog.btrim(p_answer #>> '{}'));
    IF v_value NOT IN ('A', 'B', 'C', 'D') THEN RETURN false; END IF;
    RETURN EXISTS (
      SELECT 1 FROM pg_catalog.jsonb_array_elements(p_question->'options') AS opt(value)
      WHERE pg_catalog.upper(opt.value->>'id') = v_value
    );
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.grade_complex_answer(p_question jsonb, p_answer jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $function$
DECLARE
  v_type text := COALESCE(p_question->>'question_type', 'pilihan_ganda');
  v_keys jsonb := p_question->'correct_answers';
  v_sorted_answer jsonb;
  v_sorted_key jsonb;
BEGIN
  IF p_answer IS NULL OR p_answer = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF v_type = 'kompleks_benar_salah' THEN
    -- Urutan penting (sejajar pernyataan); elemen null = belum lengkap.
    IF pg_catalog.jsonb_typeof(p_answer) <> 'array' THEN RETURN NULL; END IF;
    IF EXISTS (
      SELECT 1 FROM pg_catalog.jsonb_array_elements(p_answer) AS e(value)
      WHERE e.value IS NULL OR e.value = 'null'::jsonb
    ) THEN RETURN NULL; END IF;
    IF v_keys IS NULL OR pg_catalog.jsonb_typeof(v_keys) <> 'array' THEN RETURN NULL; END IF;
    RETURN p_answer = v_keys;

  ELSIF v_type = 'kompleks_jawaban_ganda' THEN
    -- Himpunan: urutan bebas, duplikat sudah ditolak validator.
    IF pg_catalog.jsonb_typeof(p_answer) <> 'array' THEN RETURN NULL; END IF;
    IF pg_catalog.jsonb_array_length(p_answer) = 0 THEN RETURN NULL; END IF;
    IF v_keys IS NULL OR pg_catalog.jsonb_typeof(v_keys) <> 'array' THEN RETURN NULL; END IF;
    SELECT pg_catalog.jsonb_agg(v ORDER BY v) INTO v_sorted_answer
      FROM (SELECT DISTINCT pg_catalog.upper(pg_catalog.btrim(e.value #>> '{}')) AS v
            FROM pg_catalog.jsonb_array_elements(p_answer) AS e(value)) s;
    SELECT pg_catalog.jsonb_agg(v ORDER BY v) INTO v_sorted_key
      FROM (SELECT DISTINCT pg_catalog.upper(pg_catalog.btrim(e.value #>> '{}')) AS v
            FROM pg_catalog.jsonb_array_elements(v_keys) AS e(value)) s;
    RETURN v_sorted_answer = v_sorted_key;

  ELSE -- pilihan_ganda
    IF pg_catalog.jsonb_typeof(p_answer) <> 'string' THEN RETURN NULL; END IF;
    RETURN pg_catalog.upper(pg_catalog.btrim(p_answer #>> '{}'))
      = pg_catalog.upper(pg_catalog.btrim(COALESCE(p_question->>'correct_answer', '')));
  END IF;
END;
$function$;

-- ----------------------------------------------------------------------
-- 3. start_exam_secure — snapshot ikut membawa kolom baru; soal yang
--    dikirim ke browser membawa jenis/level/indikator/pernyataan
--    (TANPA kunci & pembahasan, seperti sebelumnya).
-- ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_exam_secure(p_exam_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_exam public.exam_packages%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_attempt public.exam_attempts%ROWTYPE;
  v_snapshot jsonb;
  v_public_questions jsonb;
  v_question_ids jsonb;
  v_total integer;
  v_available integer;
  v_duration integer;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  -- Mencegah dua permintaan bersamaan membuat dua sesi.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_user_id::text || ':' || p_exam_id::text,
      0
    )
  );

  SELECT *
  INTO v_exam
  FROM public.exam_packages
  WHERE id = p_exam_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paket ujian tidak ditemukan.';
  END IF;

  IF v_exam.is_active IS NOT TRUE
     OR v_exam.is_published IS NOT TRUE
     OR v_exam.status <> 'Published' THEN
    RAISE EXCEPTION 'Paket ujian belum tersedia.';
  END IF;

  IF v_exam.start_time IS NOT NULL
     AND pg_catalog.clock_timestamp() < v_exam.start_time THEN
    RAISE EXCEPTION 'Ujian belum dimulai.';
  END IF;

  IF v_exam.end_time IS NOT NULL
     AND pg_catalog.clock_timestamp() > v_exam.end_time THEN
    RAISE EXCEPTION 'Waktu ujian telah berakhir.';
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil pengguna tidak ditemukan.';
  END IF;

  IF NOT public.is_gradeup_admin()
     AND v_profile.grade IS DISTINCT FROM v_exam.grade THEN
    RAISE EXCEPTION 'Paket ujian ini tidak sesuai dengan kelas pada profil Anda.';
  END IF;

  IF v_exam.premium IS TRUE
     AND NOT (
       v_profile.plan = 'Premium' AND v_profile.is_premium IS TRUE
       AND v_profile.premium_until IS NOT NULL
       AND v_profile.premium_until > pg_catalog.clock_timestamp()
     ) THEN
    RAISE EXCEPTION
      'Paket ini hanya tersedia untuk pengguna Premium aktif.';
  END IF;

  v_duration := GREATEST(
    1,
    COALESCE(v_exam.duration, v_exam.duration_minutes, 30)
  );

  -- Lanjutkan sesi yang masih aktif.
  SELECT *
  INTO v_attempt
  FROM public.exam_attempts
  WHERE user_id = v_user_id
    AND exam_id = p_exam_id
    AND status = 'in_progress'
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_attempt.question_snapshot IS NULL
       OR pg_catalog.jsonb_typeof(v_attempt.question_snapshot) <> 'array' THEN
      RAISE EXCEPTION
        'Snapshot sesi ujian tidak ditemukan. Hubungi administrator.';
    END IF;

    -- Ambil gambar dari snapshot. Untuk sesi lama yang belum mempunyai
    -- image_url / kolom kompleks, gunakan nilai terbaru dari questions.
    SELECT COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', item.value->'id',
          'category', item.value->'category',
          'question_text', item.value->'question_text',
          'options', item.value->'options',
          'question_type', CASE WHEN item.value ? 'question_type' THEN item.value->'question_type' ELSE pg_catalog.to_jsonb(q.question_type) END,
          'level', CASE WHEN item.value ? 'level' THEN item.value->'level' ELSE pg_catalog.to_jsonb(q.level) END,
          'indicator', CASE WHEN item.value ? 'indicator' THEN item.value->'indicator' ELSE pg_catalog.to_jsonb(q.indicator) END,
          'statements', CASE WHEN item.value ? 'statements' THEN item.value->'statements' ELSE pg_catalog.to_jsonb(COALESCE(q.statements, '[]'::jsonb)) END,
          'image_url',
            CASE
              WHEN item.value ? 'image_url'
                THEN item.value->'image_url'
              ELSE pg_catalog.to_jsonb(q.image_url)
            END
        )
        ORDER BY item.ordinality
      ),
      '[]'::jsonb
    )
    INTO v_public_questions
    FROM pg_catalog.jsonb_array_elements(v_attempt.question_snapshot)
      WITH ORDINALITY AS item(value, ordinality)
    LEFT JOIN public.questions q
      ON q.id = (item.value->>'id')::uuid;

    RETURN pg_catalog.jsonb_build_object(
      'attempt_id', v_attempt.id,
      'duration', v_duration,
      'started_at', v_attempt.created_at,
      'expires_at',
        v_attempt.created_at + pg_catalog.make_interval(mins => v_duration),
      'questions', v_public_questions,
      'saved_answers', COALESCE(v_attempt.answers, '{}'::jsonb),
      'resumed', true
    );
  END IF;

  -- Ambil jumlah soal yang ditentukan admin.
  v_total := COALESCE(v_exam.question_count, 0);

  IF v_total < 1 THEN
    RAISE EXCEPTION 'Jumlah soal paket belum ditentukan.';
  END IF;

  SELECT COUNT(*)::integer
  INTO v_available
  FROM public.questions
  WHERE exam_package_id = p_exam_id;

  IF v_available < v_total THEN
    RAISE EXCEPTION
      'Jumlah soal dalam paket belum mencukupi. Dibutuhkan %, tersedia %.',
      v_total, v_available;
  END IF;

  -- Pilih soal secara acak dan simpan snapshot (termasuk kunci &
  -- kolom kompleks — snapshot tidak pernah dikirim utuh ke browser).
  SELECT pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id', selected.id,
      'category', selected.category,
      'question_text', selected.question_text,
      'options', selected.options,
      'image_url', selected.image_url,
      'correct_answer', selected.correct_answer,
      'correct_answers', selected.correct_answers,
      'question_type', selected.question_type,
      'level', selected.level,
      'indicator', selected.indicator,
      'statements', selected.statements,
      'explanation', selected.explanation
    )
    ORDER BY selected.random_order
  )
  INTO v_snapshot
  FROM (
    SELECT
      q.id,
      q.category,
      q.question_text,
      q.options,
      q.image_url,
      q.correct_answer,
      q.correct_answers,
      q.question_type,
      q.level,
      q.indicator,
      q.statements,
      q.explanation,
      pg_catalog.random() AS random_order
    FROM public.questions q
    WHERE q.exam_package_id = p_exam_id
    ORDER BY pg_catalog.random()
    LIMIT v_total
  ) selected;

  SELECT pg_catalog.jsonb_agg(item.value->'id')
  INTO v_question_ids
  FROM pg_catalog.jsonb_array_elements(v_snapshot) AS item(value);

  INSERT INTO public.exam_attempts (
    user_id,
    exam_id,
    score,
    answers,
    status,
    correct_count,
    wrong_count,
    total_questions,
    is_passed,
    question_ids,
    xp_earned,
    question_snapshot
  )
  VALUES (
    v_user_id,
    p_exam_id,
    0,
    '{}'::jsonb,
    'in_progress',
    0,
    0,
    v_total,
    false,
    v_question_ids,
    0,
    v_snapshot
  )
  RETURNING * INTO v_attempt;

  -- Kirim soal tanpa kunci jawaban dan pembahasan.
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', item.value->'id',
        'category', item.value->'category',
        'question_text', item.value->'question_text',
        'options', item.value->'options',
        'question_type', item.value->'question_type',
        'level', item.value->'level',
        'indicator', item.value->'indicator',
        'statements', item.value->'statements',
        'image_url', item.value->'image_url'
      )
      ORDER BY item.ordinality
    ),
    '[]'::jsonb
  )
  INTO v_public_questions
  FROM pg_catalog.jsonb_array_elements(v_snapshot)
    WITH ORDINALITY AS item(value, ordinality);

  RETURN pg_catalog.jsonb_build_object(
    'attempt_id', v_attempt.id,
    'duration', v_duration,
    'started_at', v_attempt.created_at,
    'expires_at',
      v_attempt.created_at + pg_catalog.make_interval(mins => v_duration),
    'questions', v_public_questions,
    'saved_answers', '{}'::jsonb,
    'resumed', false
  );
END;
$function$;

-- ----------------------------------------------------------------------
-- 4. get_exam_questions — kolom baru ikut dikembalikan (dipakai
--    pemanggil lama; penambahan kolom di akhir tidak merusak mereka).
-- ----------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_exam_questions(uuid);

CREATE OR REPLACE FUNCTION public.get_exam_questions(p_exam_id uuid)
 RETURNS TABLE(id uuid, category text, question_text text, options jsonb, question_type text, level smallint, indicator text, statements jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_package public.exam_packages%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_available integer;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT *
  INTO v_package
  FROM public.exam_packages
  WHERE exam_packages.id = p_exam_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paket ujian tidak ditemukan.';
  END IF;

  IF v_package.is_active IS DISTINCT FROM true
     OR v_package.is_published IS DISTINCT FROM true
     OR v_package.status IS DISTINCT FROM 'Published' THEN
    RAISE EXCEPTION 'Paket ujian belum tersedia.';
  END IF;

  IF v_package.start_time IS NOT NULL
     AND now() < v_package.start_time THEN
    RAISE EXCEPTION 'Ujian belum dimulai.';
  END IF;

  IF v_package.end_time IS NOT NULL
     AND now() > v_package.end_time THEN
    RAISE EXCEPTION 'Masa ujian telah berakhir.';
  END IF;

  IF v_package.premium IS TRUE THEN
    SELECT *
    INTO v_profile
    FROM public.profiles
    WHERE profiles.id = v_user_id;

    IF NOT FOUND
       OR v_profile.is_premium IS DISTINCT FROM true
       OR v_profile.premium_until IS NULL
       OR v_profile.premium_until <= now() THEN
      RAISE EXCEPTION 'Paket ini memerlukan akses Premium aktif.';
    END IF;
  END IF;

  IF COALESCE(v_package.question_count, 0) <= 0 THEN
    RAISE EXCEPTION 'Jumlah soal paket belum diatur.';
  END IF;

  SELECT COUNT(*)::integer
  INTO v_available
  FROM public.questions AS q
  WHERE q.exam_package_id = p_exam_id;

  IF v_available < v_package.question_count THEN
    RAISE EXCEPTION
      'Soal dalam paket tidak mencukupi. Dibutuhkan %, tersedia %.',
      v_package.question_count,
      v_available;
  END IF;

  RETURN QUERY
  SELECT
    selected.id,
    selected.category,
    selected.question_text,
    selected.options,
    selected.question_type,
    selected.level,
    selected.indicator,
    selected.statements
  FROM (
    SELECT
      q.id,
      q.category,
      q.question_text,
      q.options,
      q.question_type,
      q.level,
      q.indicator,
      q.statements
    FROM public.questions AS q
    WHERE q.exam_package_id = p_exam_id
    ORDER BY random()
    LIMIT v_package.question_count
  ) AS selected;
END;
$function$;

-- ----------------------------------------------------------------------
-- 5. submit_exam_session_secure — satu-satunya perubahan: blok
--    penilaian jawaban. Sebelumnya: jawaban harus string A–D (soal
--    kompleks akan ditolak). Sesudahnya: cabang per jenis soal lewat
--    is_valid_complex_answer + grade_complex_answer (all-or-nothing).
--    Rumus skor, XP, dan penguncian sesi TIDAK berubah.
-- ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_exam_session_secure(p_attempt_id uuid, p_answers jsonb)
 RETURNS TABLE(attempt_id uuid, score integer, correct_count integer, wrong_count integer, unanswered_count integer, total_questions integer, is_passed boolean, xp_earned integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_attempt public.exam_attempts%ROWTYPE;
  v_exam public.exam_packages%ROWTYPE;
  v_profile public.profiles%ROWTYPE;

  v_correct integer := 0;
  v_wrong integer := 0;
  v_unanswered integer := 0;
  v_total integer := 0;
  v_score integer := 0;
  v_xp integer := 0;
  v_passed boolean := false;

  v_question jsonb;
  v_answer jsonb;
  v_question_id text;
  v_is_correct boolean;
  v_new_total_xp integer;
  v_duration integer;
  v_deadline timestamptz;
  v_now timestamptz;
  v_effective_answers jsonb;
  v_is_expired boolean;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi ujian tidak ditemukan.';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Sesi ujian sudah diselesaikan atau tidak aktif.';
  END IF;

  IF v_attempt.question_snapshot IS NULL
     OR pg_catalog.jsonb_typeof(v_attempt.question_snapshot) <> 'array' THEN
    RAISE EXCEPTION 'Snapshot soal tidak ditemukan.';
  END IF;

  SELECT *
  INTO v_exam
  FROM public.exam_packages
  WHERE id = v_attempt.exam_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paket ujian tidak ditemukan.';
  END IF;

  v_duration := GREATEST(
    1,
    COALESCE(v_exam.duration, v_exam.duration_minutes, 30)
  );

  v_now := pg_catalog.clock_timestamp();

  v_deadline :=
    v_attempt.created_at + pg_catalog.make_interval(mins => v_duration);

  v_is_expired := v_now > v_deadline;

  -- Sebelum tenggat, gunakan jawaban terbaru dari browser.
  -- Setelah tenggat, hanya gunakan jawaban yang tersimpan.
  IF v_is_expired THEN
    v_effective_answers := COALESCE(
      v_attempt.answers,
      '{}'::jsonb
    );
  ELSE
    IF p_answers IS NULL
       OR pg_catalog.jsonb_typeof(p_answers) <> 'object' THEN
      RAISE EXCEPTION 'Format jawaban tidak valid.';
    END IF;

    v_effective_answers := p_answers;
  END IF;

  v_total := pg_catalog.jsonb_array_length(v_attempt.question_snapshot);

  IF v_total < 1 OR v_total <> v_attempt.total_questions THEN
    RAISE EXCEPTION 'Jumlah soal sesi tidak valid.';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM pg_catalog.jsonb_object_keys(v_effective_answers)
  ) > v_total THEN
    RAISE EXCEPTION 'Terdapat jawaban untuk soal yang tidak termasuk sesi.';
  END IF;

  -- Pastikan tidak ada ID soal asing.
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_object_keys(v_effective_answers) AS submitted(key)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_catalog.jsonb_array_elements(v_attempt.question_snapshot) AS item(value)
      WHERE item.value->>'id' = submitted.key
    )
  ) THEN
    RAISE EXCEPTION 'Terdapat jawaban untuk soal di luar sesi ujian.';
  END IF;

  -- Penilaian seluruhnya dilakukan di server.
  FOR v_question IN
    SELECT value
    FROM pg_catalog.jsonb_array_elements(v_attempt.question_snapshot)
  LOOP
    v_question_id := v_question->>'id';

    v_answer := v_effective_answers->v_question_id;

    IF v_answer IS NULL OR v_answer = 'null'::jsonb THEN
      v_unanswered := v_unanswered + 1;
      CONTINUE;
    END IF;

    -- Cabang per jenis soal (PG lama: string A-D; B/S & Jawaban
    -- Ganda: array jsonb). Format malformed tetap ditolak.
    IF NOT public.is_valid_complex_answer(v_question, v_answer) THEN
      RAISE EXCEPTION 'Format jawaban tidak valid.';
    END IF;

    v_is_correct := public.grade_complex_answer(v_question, v_answer);

    IF v_is_correct IS NULL THEN
      -- Jawaban belum lengkap (mis. baru 2 dari 3 pernyataan):
      -- dihitung belum dijawab, bukan salah.
      v_unanswered := v_unanswered + 1;
    ELSIF v_is_correct THEN
      v_correct := v_correct + 1;
    ELSE
      v_wrong := v_wrong + 1;
    END IF;
  END LOOP;

  -- Hitung nilai.
  v_score := pg_catalog.round(
    (v_correct::numeric / v_total::numeric) * 100
  );

  v_passed := v_score >= COALESCE(v_exam.passing_score, 70);

  -- Rumus XP tetap sama.
  IF v_passed THEN
    v_xp := 250 + (v_score * 5);

    IF v_score = 100 THEN
      v_xp := v_xp + 500;
    END IF;
  ELSE
    v_xp := v_score * 2;
  END IF;

  -- Kunci hasil sesi. XP hanya diberikan dalam transaksi ini.
  UPDATE public.exam_attempts
  SET
    score = v_score,
    answers = v_effective_answers,
    status = 'completed',
    correct_count = v_correct,
    wrong_count = v_wrong,
    total_questions = v_total,
    is_passed = v_passed,
    xp_earned = v_xp,
    duration_seconds = LEAST(
      GREATEST(
        0,
        pg_catalog.floor(
          EXTRACT(EPOCH FROM (v_now - v_attempt.created_at))
        )::integer
      ),
      v_duration * 60
    )
  WHERE id = p_attempt_id
    AND user_id = v_user_id
    AND status = 'in_progress';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi ujian gagal diselesaikan.';
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil pengguna tidak ditemukan.';
  END IF;

  v_new_total_xp := COALESCE(v_profile.total_xp, 0) + v_xp;

  UPDATE public.profiles
  SET
    total_xp = v_new_total_xp,
    all_time_xp = COALESCE(all_time_xp, 0) + v_xp,
    level = GREATEST(1, 1 + (v_new_total_xp / 500)),
    updated_at = pg_catalog.now()
  WHERE id = v_user_id;

  RETURN QUERY
  SELECT
    p_attempt_id,
    v_score,
    v_correct,
    v_wrong,
    v_unanswered,
    v_total,
    v_passed,
    v_xp;
END;
$function$;

-- ----------------------------------------------------------------------
-- 6. save_exam_session_progress_secure — validasi progres ikut cabang
--    per jenis soal (sebelumnya menolak apa pun selain string A–D,
--    sehingga jawaban kompleks tidak bisa tersimpan saat resume).
-- ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_exam_session_progress_secure(p_attempt_id uuid, p_answers jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_attempt public.exam_attempts%ROWTYPE;
  v_exam public.exam_packages%ROWTYPE;
  v_entry record;
  v_question jsonb;
  v_total integer;
  v_answered_count integer := 0;
  v_duration integer;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  IF p_answers IS NULL
     OR pg_catalog.jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'Format jawaban tidak valid.';
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi ujian tidak ditemukan.';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Sesi ujian sudah tidak aktif.';
  END IF;

  IF v_attempt.question_snapshot IS NULL
     OR pg_catalog.jsonb_typeof(v_attempt.question_snapshot) <> 'array' THEN
    RAISE EXCEPTION 'Snapshot soal tidak ditemukan.';
  END IF;

  SELECT *
  INTO v_exam
  FROM public.exam_packages
  WHERE id = v_attempt.exam_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paket ujian tidak ditemukan.';
  END IF;

  v_duration := GREATEST(
    1,
    COALESCE(v_exam.duration, v_exam.duration_minutes, 30)
  );

  IF pg_catalog.clock_timestamp() >
     v_attempt.created_at + pg_catalog.make_interval(mins => v_duration) THEN
    RAISE EXCEPTION 'Waktu ujian telah habis. Progres baru tidak dapat disimpan.';
  END IF;

  v_total := pg_catalog.jsonb_array_length(v_attempt.question_snapshot);

  IF v_total < 1 OR v_total <> v_attempt.total_questions THEN
    RAISE EXCEPTION 'Jumlah soal sesi tidak valid.';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM pg_catalog.jsonb_object_keys(p_answers)
  ) > v_total THEN
    RAISE EXCEPTION 'Jumlah jawaban tidak valid.';
  END IF;

  FOR v_entry IN
    SELECT key, value
    FROM pg_catalog.jsonb_each(p_answers)
  LOOP
    SELECT item.value
    INTO v_question
    FROM pg_catalog.jsonb_array_elements(v_attempt.question_snapshot)
      AS item(value)
    WHERE item.value->>'id' = v_entry.key
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Terdapat jawaban untuk soal di luar sesi ujian.';
    END IF;

    IF v_entry.value = 'null'::jsonb THEN
      CONTINUE;
    END IF;

    IF NOT public.is_valid_complex_answer(v_question, v_entry.value) THEN
      RAISE EXCEPTION 'Format pilihan jawaban tidak valid.';
    END IF;

    v_answered_count := v_answered_count + 1;
  END LOOP;

  UPDATE public.exam_attempts
  SET answers = p_answers
  WHERE id = p_attempt_id
    AND user_id = v_user_id
    AND status = 'in_progress';

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'saved_answers', v_answered_count,
    'total_questions', v_total
  );
END;
$function$;

-- ----------------------------------------------------------------------
-- 7. get_exam_attempt_review — tambah kolom jenis/level/indikator/
--    pernyataan/kunci di AKHIR daftar (pemanggil lama tidak terganggu).
--    user_answer tetap teks (untuk jawaban kompleks berupa teks JSON,
--    mis. '["A","C"]'); tampilan per-pernyataan di halaman hasil
--    adalah pekerjaan lanjutan, bukan bagian PR ini.
-- ----------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_exam_attempt_review(uuid);

CREATE OR REPLACE FUNCTION public.get_exam_attempt_review(p_attempt_id uuid)
 RETURNS TABLE(question_id uuid, category text, question_text text, options jsonb, correct_answer text, explanation text, user_answer text, question_type text, level smallint, indicator text, statements jsonb, correct_answers jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_attempt public.exam_attempts%ROWTYPE;
  v_question_id uuid;
  v_answer text;
  v_item jsonb;
  v_question_ids jsonb;
BEGIN
  -- 1. Validasi pengguna
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  -- 2. Ambil hasil ujian milik pengguna
  SELECT *
  INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id
    AND user_id = v_user_id
    AND status = 'completed';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hasil ujian tidak ditemukan atau tidak dapat diakses.';
  END IF;

  IF v_attempt.answers IS NULL THEN
    RAISE EXCEPTION 'Detail jawaban sudah melewati masa penyimpanan.';
  END IF;

  -- 3. Prioritaskan snapshot untuk ujian baru
  IF v_attempt.question_snapshot IS NOT NULL
     AND jsonb_typeof(v_attempt.question_snapshot) = 'array'
     AND jsonb_array_length(v_attempt.question_snapshot) > 0 THEN

    FOR v_item IN
      SELECT item.value
      FROM jsonb_array_elements(v_attempt.question_snapshot)
        WITH ORDINALITY AS item(value, ordinality)
      ORDER BY item.ordinality
    LOOP
      v_question_id := (v_item->>'id')::uuid;
      v_answer := v_attempt.answers ->> v_question_id::text;

      RETURN QUERY
      SELECT
        v_question_id,
        v_item->>'category',
        v_item->>'question_text',
        v_item->'options',
        v_item->>'correct_answer',
        COALESCE(
          v_item->>'explanation',
          'Belum ada pembahasan.'
        ),
        CASE
          WHEN v_answer IS NULL THEN NULL
          WHEN v_answer ~ '^[0-9]+$' THEN
            COALESCE(
              (
                SELECT opt.value->>'id'
                FROM jsonb_array_elements(v_item->'options')
                  WITH ORDINALITY AS opt(value, ordinality)
                WHERE opt.ordinality = v_answer::integer + 1
              ),
              v_answer
            )
          ELSE v_answer
        END,
        COALESCE(v_item->>'question_type', 'pilihan_ganda'),
        CASE WHEN v_item ? 'level' THEN (v_item->>'level')::smallint ELSE NULL END,
        v_item->>'indicator',
        COALESCE(v_item->'statements', '[]'::jsonb),
        v_item->'correct_answers';
    END LOOP;

    RETURN;
  END IF;

  -- 4. Fallback untuk riwayat ujian lama
  IF v_attempt.question_ids IS NOT NULL
     AND jsonb_typeof(v_attempt.question_ids) = 'array'
     AND jsonb_array_length(v_attempt.question_ids) > 0 THEN

    v_question_ids := v_attempt.question_ids;

  ELSE
    SELECT COALESCE(
      jsonb_agg(item.key::uuid ORDER BY item.key),
      '[]'::jsonb
    )
    INTO v_question_ids
    FROM jsonb_object_keys(v_attempt.answers) AS item(key);
  END IF;

  -- 5. Ambil soal lama berdasarkan ID
  FOR v_question_id IN
    SELECT item.value::text::uuid
    FROM jsonb_array_elements(v_question_ids) AS item(value)
  LOOP
    v_answer := v_attempt.answers ->> v_question_id::text;

    RETURN QUERY
    SELECT
      q.id,
      q.category,
      q.question_text,
      q.options,
      q.correct_answer,
      COALESCE(q.explanation, 'Belum ada pembahasan.'),
      CASE
        WHEN v_answer IS NULL THEN NULL
        WHEN v_answer ~ '^[0-9]+$' THEN
          COALESCE(
            (
              SELECT opt.value->>'id'
              FROM jsonb_array_elements(q.options)
                WITH ORDINALITY AS opt(value, ordinality)
              WHERE opt.ordinality = v_answer::integer + 1
            ),
            v_answer
          )
        ELSE v_answer
      END,
      q.question_type,
      q.level,
      q.indicator,
      q.statements,
      q.correct_answers
    FROM public.questions AS q
    WHERE q.id = v_question_id
      AND q.exam_package_id = v_attempt.exam_id;
  END LOOP;

END;
$function$;

-- ----------------------------------------------------------------------
-- 8. get_my_wrong_questions — soal kompleks DIKECUALIKAN dari "Ulangi
--    Soal yang Salah": halaman itu membandingkan jawaban sebagai satu
--    huruf (user_answer <> correct_answer) dan tidak bisa menilai
--    Benar/Salah per pernyataan / himpunan jawaban. Tanpa filter ini,
--    soal kompleks yang salah akan muncul di sana selamanya (tidak
--    pernah bisa dijawab benar) — soal kompleks diulang lewat Latihan
--    TKA, bukan lewat halaman ini.
-- ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_wrong_questions(p_limit integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 20));
  v_has_attempts boolean;
  v_has_detail boolean;
  v_total_wrong integer;
  v_questions jsonb;
begin
  if v_user_id is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select exists (
    select 1 from public.exam_attempts
    where user_id = v_user_id and status = 'completed'
  ) into v_has_attempts;

  select exists (
    select 1 from public.exam_attempts
    where user_id = v_user_id and status = 'completed'
      and answers is not null
  ) into v_has_detail;

  with recent_attempts as (
    select a.id, a.exam_id, a.answers, a.question_snapshot,
           a.question_ids, a.created_at
    from public.exam_attempts a
    where a.user_id = v_user_id
      and a.status = 'completed'
      and a.answers is not null
    order by a.created_at desc
    limit 50
  ),
  snapshot_items as (
    select
      ra.created_at,
      ra.exam_id,
      (item->>'id')::uuid as question_id,
      item->>'category' as category,
      item->>'question_text' as question_text,
      item->'options' as options,
      item->>'correct_answer' as correct_answer,
      nullif(item->>'explanation', '') as explanation,
      item->>'image_url' as image_url,
      case
        when (ra.answers->>(item->>'id')) ~ '^[0-9]+$' then
          coalesce(
            (select opt->>'id'
             from jsonb_array_elements(item->'options')
               with ordinality as o(opt, ord)
             where ord = (ra.answers->>(item->>'id'))::integer + 1),
            ra.answers->>(item->>'id'))
        else ra.answers->>(item->>'id')
      end as user_answer
    from recent_attempts ra,
         jsonb_array_elements(coalesce(ra.question_snapshot, '[]'::jsonb)) item
    where jsonb_typeof(coalesce(ra.question_snapshot, '[]'::jsonb)) = 'array'
      and jsonb_array_length(coalesce(ra.question_snapshot, '[]'::jsonb)) > 0
      -- Hanya Pilihan Ganda: halaman ulangi-soal-salah menilai satu huruf.
      and coalesce(item->>'question_type', 'pilihan_ganda') = 'pilihan_ganda'
  ),
  legacy_items as (
    select
      ra.created_at,
      ra.exam_id,
      q.id as question_id,
      q.category,
      q.question_text,
      q.options,
      q.correct_answer,
      nullif(q.explanation, '') as explanation,
      q.image_url,
      case
        when (ra.answers->>q.id::text) ~ '^[0-9]+$' then
          coalesce(
            (select opt->>'id'
             from jsonb_array_elements(q.options)
               with ordinality as o(opt, ord)
             where ord = (ra.answers->>q.id::text)::integer + 1),
            ra.answers->>q.id::text)
        else ra.answers->>q.id::text
      end as user_answer
    from recent_attempts ra
    join public.questions q
      on q.exam_package_id = ra.exam_id
     and ra.question_ids @> jsonb_build_array(q.id::text)
    where coalesce(jsonb_array_length(
            case when jsonb_typeof(ra.question_snapshot) = 'array'
                 then ra.question_snapshot else '[]'::jsonb end), 0) = 0
      -- Hanya Pilihan Ganda (alasan sama seperti di atas).
      and coalesce(q.question_type, 'pilihan_ganda') = 'pilihan_ganda'
  ),
  all_items as (
    select * from snapshot_items
    union all
    select * from legacy_items
  ),
  latest_per_question as (
    select distinct on (question_id) *
    from all_items
    where question_id is not null
      and question_text is not null
      and options is not null
      and correct_answer is not null
    order by question_id, created_at desc
  ),
  wrong as (
    select l.*, ep.title as exam_title
    from latest_per_question l
    left join public.exam_packages ep on ep.id = l.exam_id
    where l.user_answer is not null
      and l.user_answer <> l.correct_answer
  )
  select
    (select count(*) from wrong),
    coalesce((
      select jsonb_agg(item order by created_at desc)
      from (
        select jsonb_build_object(
          'question_id', w.question_id,
          'category', w.category,
          'question_text', w.question_text,
          'options', w.options,
          'correct_answer', w.correct_answer,
          'explanation', w.explanation,
          'image_url', w.image_url,
          'exam_title', w.exam_title,
          'last_wrong_at', w.created_at
        ) as item, w.created_at
        from wrong w
        order by w.created_at desc
        limit v_limit
      ) picked
    ), '[]'::jsonb)
  into v_total_wrong, v_questions;

  return jsonb_build_object(
    'has_attempts', v_has_attempts,
    'has_detail', v_has_detail,
    'total_wrong', coalesce(v_total_wrong, 0),
    'questions', coalesce(v_questions, '[]'::jsonb)
  );
end;
$function$;

-- ----------------------------------------------------------------------
-- 9. get_tka_practice_questions — soal LATIHAN TKA untuk halaman
--    /dashboard/tka-latihan: 2 soal acak per level (L1–L5), total 10,
--    urutan menanjak. Bila satu level kekurangan soal, sisa kuota
--    diisi soal acak level lain (kategori & kelas sama).
--
--    PERHATIAN KEAMANAN: RPC ini SENGAJA mengembalikan kunci &
--    pembahasan (latihan klien ala OneDumind: umpan balik langsung).
--    JANGAN dipakai untuk ujian resmi/tryout — ujian tetap lewat
--    start/submit_exam_secure yang tidak pernah mengirim kunci.
-- ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_tka_practice_questions(
  p_category text DEFAULT 'Matematika',
  p_grade integer DEFAULT 6,
  p_limit integer DEFAULT 10
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 20));
  v_per_level integer := greatest(1, v_limit / 5);
  v_rows jsonb := '[]'::jsonb;
  v_picked integer := 0;
  v_topup jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  -- 2 soal acak per level (atau kurang bila stok level itu kurang).
  SELECT COALESCE(
    pg_catalog.jsonb_agg(item ORDER BY level_sort),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT
      pg_catalog.jsonb_build_object(
        'id', q.id,
        'category', q.category,
        'grade', q.grade,
        'question_text', q.question_text,
        'options', q.options,
        'image_url', q.image_url,
        'question_type', q.question_type,
        'level', q.level,
        'indicator', q.indicator,
        'statements', q.statements,
        'correct_answers', q.correct_answers,
        'correct_answer', q.correct_answer,
        'explanation', q.explanation
      ) AS item,
      lv.l AS level_sort
    FROM (VALUES (1), (2), (3), (4), (5)) AS lv(l)
    CROSS JOIN LATERAL (
      SELECT q2.*
      FROM public.questions q2
      WHERE q2.category = p_category
        AND q2.grade = p_grade
        AND q2.level = lv.l
      ORDER BY pg_catalog.random()
      LIMIT v_per_level
    ) q
  ) picked;

  v_picked := pg_catalog.jsonb_array_length(v_rows);

  -- Tambal kekurangan dari level lain (di luar yang sudah terpilih).
  IF v_picked < v_limit THEN
    SELECT COALESCE(
      pg_catalog.jsonb_agg(item ORDER BY level_sort, random_order),
      '[]'::jsonb
    )
    INTO v_topup
    FROM (
      SELECT
        pg_catalog.jsonb_build_object(
          'id', q.id,
          'category', q.category,
          'grade', q.grade,
          'question_text', q.question_text,
          'options', q.options,
          'image_url', q.image_url,
          'question_type', q.question_type,
          'level', q.level,
          'indicator', q.indicator,
          'statements', q.statements,
          'correct_answers', q.correct_answers,
          'correct_answer', q.correct_answer,
          'explanation', q.explanation
        ) AS item,
        COALESCE(q.level, 99) AS level_sort,
        pg_catalog.random() AS random_order
      FROM public.questions q
      WHERE q.category = p_category
        AND q.grade = p_grade
        AND NOT (q.id::text = ANY (
          SELECT elem->>'id'
          FROM pg_catalog.jsonb_array_elements(v_rows) AS elem
        ))
      ORDER BY level_sort, random_order
      LIMIT v_limit - v_picked
    ) topup;

    IF v_topup IS NOT NULL AND pg_catalog.jsonb_array_length(v_topup) > 0 THEN
      v_rows := v_rows || v_topup;
    END IF;
  END IF;

  RETURN v_rows;
END;
$function$;

REVOKE ALL ON FUNCTION public.grade_complex_answer(jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_valid_complex_answer(jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_tka_practice_questions(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tka_practice_questions(text, integer, integer) TO authenticated;
