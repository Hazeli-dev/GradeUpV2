-- Snapshot ujian ramping (efisiensi database, 2026-12-14)
--
-- Masalah: setiap pengerjaan ujian menyimpan salinan lengkap soal +
-- kunci + pembahasan di exam_attempts.question_snapshot
-- (rata-rata +-4.579 byte/ujian selesai, +-277 byte/soal).
--
-- Perubahan: attempt BARU cukup menyimpan question_ids (urutan tampil)
-- + answers; question_snapshot = NULL. Soal asli diambil dari bank soal
-- (public.questions) saat resume, simpan progres, penilaian, review,
-- ulangi-soal-salah, dan peta penguasaan.
--
-- Yang TIDAK berubah:
-- * Snapshot attempt lama tidak disentuh/dihapus sama sekali. Audit
--   2026-12-14: 255 dari 720 soal snapshot lama sudah tidak ada di bank
--   soal, jadi menghapusnya akan merusak review lama.
-- * Hasil belajar (score, correct/wrong_count, is_passed,
--   duration_seconds, xp_earned, created_at) tetap selamanya.
-- * Tanda tangan & bentuk balikan semua RPC sama; frontend tidak berubah.
-- * Retensi detail jawaban (maks. 50 ujian selesai terakhir/siswa)
--   lewat cleanup_old_exam_attempts tidak berubah.
--
-- Konsekuensi yang disadari: bila admin mengedit/menghapus soal di bank
-- setelah siswa mengerjakan, review attempt baru mengikuti isi bank
-- terbaru (soal terhapus tampil sebagai baris penanda di review dan
-- dihitung belum dijawab bila terhapus di tengah sesi). Admin sebaiknya
-- tidak menghapus soal paket yang masih aktif.
--
-- Idempotent: semua CREATE OR REPLACE + REVOKE; aman dijalankan ulang.

-- Helper internal: daftar soal lengkap (termasuk kunci) untuk satu attempt.
-- Attempt lama bersnapshot -> snapshot apa adanya (fidelitas historis).
-- Attempt baru (snapshot NULL) -> soal asli dari bank soal, urut question_ids.
-- Hanya dipanggil dari fungsi SECURITY DEFINER lain; tidak untuk klien.
CREATE OR REPLACE FUNCTION public.exam_attempt_questions_jsonb(
  p_question_snapshot jsonb,
  p_question_ids jsonb
)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN pg_catalog.jsonb_typeof(p_question_snapshot) = 'array'
     AND pg_catalog.jsonb_array_length(p_question_snapshot) > 0
      THEN p_question_snapshot
    ELSE COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', q.id,
          'category', q.category,
          'question_text', q.question_text,
          'options', q.options,
          'image_url', q.image_url,
          'correct_answer', q.correct_answer,
          'correct_answers', q.correct_answers,
          'question_type', q.question_type,
          'level', q.level,
          'indicator', q.indicator,
          'statements', q.statements,
          'explanation', q.explanation
        )
        ORDER BY ids.ordinality
      )
      FROM pg_catalog.jsonb_array_elements(
        COALESCE(p_question_ids, '[]'::jsonb)
      ) WITH ORDINALITY AS ids(value, ordinality)
      JOIN public.questions q
        ON q.id = CASE
             WHEN ids.value #>> '{}' ~ '^[0-9a-fA-F-]{36}$'
               THEN (ids.value #>> '{}')::uuid
           END
    ), '[]'::jsonb)
  END;
$function$;

REVOKE ALL ON FUNCTION public.exam_attempt_questions_jsonb(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;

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
     AND v_exam.category NOT IN ('TKA Matematika', 'TKA Bahasa Indonesia')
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
    -- Sesi lama (bersnapshot): pakai snapshot. Sesi baru (snapshot NULL):
    -- soal diambil dari bank soal berdasarkan question_ids.
    IF v_attempt.question_snapshot IS NOT NULL
       AND pg_catalog.jsonb_typeof(v_attempt.question_snapshot) = 'array'
       AND pg_catalog.jsonb_array_length(v_attempt.question_snapshot) > 0 THEN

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
    ELSE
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
      FROM pg_catalog.jsonb_array_elements(
        public.exam_attempt_questions_jsonb(NULL, v_attempt.question_ids)
      ) WITH ORDINALITY AS item(value, ordinality);

      IF pg_catalog.jsonb_array_length(v_public_questions) < 1 THEN
        RAISE EXCEPTION
          'Soal sesi ujian tidak ditemukan. Hubungi administrator.';
      END IF;
    END IF;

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

  -- Pilih soal secara acak. Attempt BARU tidak menyimpan snapshot soal:
  -- cukup question_ids (sesuai urutan tampil) + answers. Soal asli diambil
  -- dari bank soal saat resume, simpan progres, penilaian, dan review.
  -- Ini memangkas rata-rata +-4,5 KB per pengerjaan ujian.
  SELECT
    pg_catalog.jsonb_agg(selected.id ORDER BY selected.random_order),
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', selected.id,
        'category', selected.category,
        'question_text', selected.question_text,
        'options', selected.options,
        'question_type', selected.question_type,
        'level', selected.level,
        'indicator', selected.indicator,
        'statements', selected.statements,
        'image_url', selected.image_url
      )
      ORDER BY selected.random_order
    )
  INTO v_question_ids, v_public_questions
  FROM (
    SELECT
      q.id,
      q.category,
      q.question_text,
      q.options,
      q.image_url,
      q.question_type,
      q.level,
      q.indicator,
      q.statements,
      pg_catalog.random() AS random_order
    FROM public.questions q
    WHERE q.exam_package_id = p_exam_id
    ORDER BY pg_catalog.random()
    LIMIT v_total
  ) selected;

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
    NULL
  )
  RETURNING * INTO v_attempt;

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
  v_questions jsonb;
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

  -- Sesi lama: snapshot. Sesi baru (snapshot NULL): bank soal via question_ids.
  v_questions := public.exam_attempt_questions_jsonb(
    v_attempt.question_snapshot, v_attempt.question_ids);

  IF pg_catalog.jsonb_array_length(v_questions) < 1 THEN
    RAISE EXCEPTION 'Soal sesi tidak ditemukan.';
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

  v_total := v_attempt.total_questions;

  IF v_total < 1 THEN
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
    FROM pg_catalog.jsonb_array_elements(v_questions)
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
  v_questions jsonb;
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

  -- Sesi lama: snapshot (dipertahankan apa adanya). Sesi baru (snapshot
  -- NULL): soal + kunci diambil dari bank soal via question_ids.
  v_questions := public.exam_attempt_questions_jsonb(
    v_attempt.question_snapshot, v_attempt.question_ids);

  IF pg_catalog.jsonb_array_length(v_questions) < 1 THEN
    RAISE EXCEPTION 'Soal sesi tidak ditemukan.';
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

  v_total := v_attempt.total_questions;

  IF v_total < 1 THEN
    RAISE EXCEPTION 'Jumlah soal sesi tidak valid.';
  END IF;

  -- Soal yang sudah tidak ada di bank soal (dihapus admin di tengah sesi)
  -- dihitung belum dijawab, bukan menggagalkan submit siswa.
  v_unanswered := GREATEST(
    0, v_total - pg_catalog.jsonb_array_length(v_questions));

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
      FROM pg_catalog.jsonb_array_elements(v_questions) AS item(value)
      WHERE item.value->>'id' = submitted.key
      UNION ALL
      SELECT 1
      FROM pg_catalog.jsonb_array_elements_text(
        COALESCE(v_attempt.question_ids, '[]'::jsonb)) AS qid(value)
      WHERE qid.value = submitted.key
    )
  ) THEN
    RAISE EXCEPTION 'Terdapat jawaban untuk soal di luar sesi ujian.';
  END IF;

  -- Penilaian seluruhnya dilakukan di server.
  FOR v_question IN
    SELECT value
    FROM pg_catalog.jsonb_array_elements(v_questions)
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

  -- 5. Ambil soal dari bank soal berdasarkan ID, sesuai urutan pengerjaan.
  -- Tanpa filter exam_package_id: soal bisa berpindah paket setelah ujian
  -- dikerjakan, dan question_ids hanya ditulis server untuk attempt milik
  -- pengguna ini. Soal yang sudah terhapus dari bank tetap ditampilkan
  -- sebagai baris penanda agar jumlah review tidak berkurang diam-diam.
  RETURN QUERY
  SELECT
    CASE
      WHEN ids.value #>> '{}' ~ '^[0-9a-fA-F-]{36}$'
        THEN (ids.value #>> '{}')::uuid
      ELSE q.id
    END,
    q.category,
    COALESCE(q.question_text, 'Soal tidak tersedia lagi di bank soal.'),
    COALESCE(q.options, '[]'::jsonb),
    q.correct_answer,
    COALESCE(q.explanation, 'Belum ada pembahasan.'),
    CASE
      WHEN (v_attempt.answers ->> (ids.value #>> '{}')) IS NULL THEN NULL
      WHEN (v_attempt.answers ->> (ids.value #>> '{}')) ~ '^[0-9]+$' THEN
        COALESCE(
          (
            SELECT opt.value->>'id'
            FROM jsonb_array_elements(q.options)
              WITH ORDINALITY AS opt(value, ordinality)
            WHERE opt.ordinality =
              (v_attempt.answers ->> (ids.value #>> '{}'))::integer + 1
          ),
          v_attempt.answers ->> (ids.value #>> '{}')
        )
      ELSE v_attempt.answers ->> (ids.value #>> '{}')
    END,
    COALESCE(q.question_type, 'pilihan_ganda'),
    q.level,
    q.indicator,
    COALESCE(q.statements, '[]'::jsonb),
    q.correct_answers
  FROM jsonb_array_elements(v_question_ids)
    WITH ORDINALITY AS ids(value, ordinality)
  LEFT JOIN public.questions AS q
    ON q.id::text = ids.value #>> '{}'
  ORDER BY ids.ordinality;

END;
$function$;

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
    join lateral (
      select (qid.value)::uuid as question_id
      from jsonb_array_elements_text(
        coalesce(ra.question_ids, '[]'::jsonb)) as qid(value)
      where qid.value ~ '^[0-9a-fA-F-]{36}$'
    ) qid on true
    join public.questions q on q.id = qid.question_id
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

CREATE OR REPLACE FUNCTION public.get_my_topic_mastery()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_grade integer;
  v_has_attempts boolean;
  v_unmapped integer;
  v_topics jsonb;
  v_total_answered integer;
  v_total_correct integer;
begin
  if v_user_id is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select p.grade into v_grade
  from public.profiles p
  where p.id = v_user_id;

  select exists (
    select 1 from public.exam_attempts
    where user_id = v_user_id and status = 'completed'
  ) into v_has_attempts;

  select count(*) into v_unmapped
  from public.exam_attempts
  where user_id = v_user_id and status = 'completed'
    and exam_id is null;

  with recent_attempts as (
    select a.id, a.exam_id, a.answers, a.question_snapshot,
           a.question_ids, a.created_at
    from public.exam_attempts a
    where a.user_id = v_user_id
      and a.status = 'completed'
      and a.answers is not null
      and a.exam_id is not null
    order by a.created_at desc
    limit 50
  ),
  snapshot_items as (
    select
      ra.exam_id,
      ra.created_at,
      (item->>'id')::uuid as question_id,
      item->>'correct_answer' as correct_answer,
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
  ),
  legacy_items as (
    select
      ra.exam_id,
      ra.created_at,
      q.id as question_id,
      q.correct_answer,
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
    join lateral (
      select (qid.value)::uuid as question_id
      from jsonb_array_elements_text(
        coalesce(ra.question_ids, '[]'::jsonb)) as qid(value)
      where qid.value ~ '^[0-9a-fA-F-]{36}$'
    ) qid on true
    join public.questions q on q.id = qid.question_id
    where coalesce(jsonb_array_length(
            case when jsonb_typeof(ra.question_snapshot) = 'array'
                 then ra.question_snapshot else '[]'::jsonb end), 0) = 0
  ),
  all_items as (
    select * from snapshot_items
    union all
    select * from legacy_items
  ),
  latest_per_question as (
    select distinct on (exam_id, question_id) *
    from all_items
    where question_id is not null
      and correct_answer is not null
    order by exam_id, question_id, created_at desc
  ),
  per_topic as (
    select
      l.exam_id,
      count(l.user_answer) as answered,
      count(*) filter (where l.user_answer = l.correct_answer) as correct,
      max(l.created_at) as last_answered_at
    from latest_per_question l
    group by l.exam_id
    having count(l.user_answer) > 0
  ),
  enriched as (
    select
      t.exam_id,
      ep.title as topic,
      ep.subject,
      ep.grade as topic_grade,
      ep.level as topic_level,
      t.answered,
      t.correct,
      round(100.0 * t.correct / t.answered)::integer as percent,
      t.last_answered_at,
      rec.id as recommended_exam_id,
      rec.title as recommended_exam_title,
      rec.grade as recommended_exam_grade
    from per_topic t
    join public.exam_packages ep on ep.id = t.exam_id
    left join lateral (
      select r.id, r.title, r.grade
      from public.exam_packages r
      where r.status = 'Published'
        and r.is_published
        and r.is_active
        and (r.start_time is null or r.start_time <= now())
        and (
          (v_grade is not null
            and r.subject = ep.subject
            and r.grade = v_grade)
          or (v_grade is null and r.id = ep.id)
        )
      order by
        exists (
          select 1 from public.exam_attempts ea
          where ea.user_id = v_user_id
            and ea.exam_id = r.id
            and ea.status = 'completed'
        ) asc,
        r.title asc
      limit 1
    ) rec on true
  )
  select
    coalesce((
      select jsonb_agg(item order by sort_percent asc, sort_answered desc)
      from (
        select jsonb_build_object(
          'exam_id', e.exam_id,
          'topic', e.topic,
          'subject', e.subject,
          'topic_grade', e.topic_grade,
          'topic_level', e.topic_level,
          'answered', e.answered,
          'correct', e.correct,
          'percent', e.percent,
          'status', case
            when e.answered < 5 then 'baru_mulai'
            when e.percent < 60 then 'perlu_latihan'
            when e.percent < 80 then 'berkembang'
            else 'kuat'
          end,
          'last_answered_at', e.last_answered_at,
          'recommended_exam_id', e.recommended_exam_id,
          'recommended_exam_title', e.recommended_exam_title,
          'recommended_exam_grade', e.recommended_exam_grade
        ) as item,
        e.percent as sort_percent,
        e.answered as sort_answered
        from enriched e
        order by e.percent asc, e.answered desc
        limit 30
      ) picked
    ), '[]'::jsonb),
    coalesce((select sum(answered) from per_topic), 0),
    coalesce((select sum(correct) from per_topic), 0)
  into v_topics, v_total_answered, v_total_correct;

  return jsonb_build_object(
    'has_attempts', v_has_attempts,
    'unmapped_attempts', coalesce(v_unmapped, 0),
    'total_answered', coalesce(v_total_answered, 0),
    'total_correct', coalesce(v_total_correct, 0),
    'topics', coalesce(v_topics, '[]'::jsonb)
  );
end;
$function$;
