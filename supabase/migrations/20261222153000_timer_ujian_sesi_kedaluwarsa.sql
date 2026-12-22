-- Perbaiki bug timer ujian: memulai ujian memulihkan sesi lama yang
-- sudah kedaluwarsa (expires_at = created_at + durasi sudah lewat),
-- sehingga halaman menampilkan 00:00 dan langsung auto-submit kosong,
-- atau sesi pulih hanya menyisakan beberapa menit.
--
-- Perilaku baru start_exam_secure:
--   1. Sesi in_progress yang BELUM kedaluwarsa tetap dilanjutkan apa
--      adanya (refresh / pindah perangkat tidak mengulang timer dan
--      jawaban tersimpan tidak hilang).
--   2. Sesi in_progress yang SUDAH kedaluwarsa tidak pernah dipulihkan.
--      - Bila ada jawaban tersimpan, sesi lama dinilai apa adanya lewat
--        submit_exam_session_secure (cabang kedaluwarsanya hanya memakai
--        jawaban tersimpan), sehingga hasil belajar tidak hilang, lalu
--        siswa memulai attempt baru dengan waktu penuh.
--      - Bila kosong, tidak ada hasil yang perlu disimpan dan tidak
--        dibuat hasil palsu skor 0: baris sesi kosong itu dipakai ulang
--        sebagai attempt baru (hemat database, tanpa baris tambahan).
--   3. Attempt baru selalu expires_at = waktu mulai + durasi penuh.
--
-- Patch fragmen persis dan fail-closed: migrasi dibatalkan bila definisi
-- fungsi yang berjalan tidak cocok dengan yang diharapkan. Idempoten:
-- menjalankan ulang migrasi ini tidak mengubah apa pun.
DO $migration$
DECLARE
  v_definition text;
  v_old_declare text := $frag$  v_duration integer;
BEGIN
  v_user_id := auth.uid();$frag$;
  v_new_declare text := $frag$  v_duration integer;
  v_resume boolean := false;
  v_reuse_attempt_id uuid;
  v_has_saved_answers boolean := false;
BEGIN
  v_user_id := auth.uid();$frag$;
  v_old_resume text := $frag$  IF FOUND THEN
    -- Sesi lama (bersnapshot): pakai snapshot. Sesi baru (snapshot NULL):$frag$;
  v_new_resume text := $frag$  IF FOUND THEN
    IF v_attempt.created_at
         + pg_catalog.make_interval(mins => v_duration)
         <= pg_catalog.clock_timestamp() THEN
      -- Sesi lama sudah kedaluwarsa: JANGAN dipulihkan, attempt baru
      -- tidak boleh mewarisi timer yang sudah habis. Jawaban tersimpan
      -- dinilai apa adanya (hasil belajar tidak hilang); sesi kosong
      -- dipakai ulang di bawah agar tidak ada hasil palsu skor 0 dan
      -- tidak ada baris tambahan.
      v_has_saved_answers := EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_each(
          COALESCE(v_attempt.answers, '{}'::jsonb)
        ) AS saved(saved_key, saved_value)
        WHERE saved.saved_value <> 'null'::jsonb
      );

      IF v_has_saved_answers THEN
        BEGIN
          PERFORM public.submit_exam_session_secure(
            v_attempt.id,
            '{}'::jsonb
          );
        EXCEPTION WHEN OTHERS THEN
          -- Penilaian sesi lama gagal (mis. soal sesi sudah hilang):
          -- jangan mengunci siswa. Sesi lama dibiarkan apa adanya dan
          -- attempt baru tetap dibuat; sesi lama tidak dipilih lagi
          -- karena attempt baru lebih muda.
          NULL;
        END;
      ELSE
        v_reuse_attempt_id := v_attempt.id;
      END IF;
    ELSE
      v_resume := true;
    END IF;
  END IF;

  IF v_resume THEN
    -- Sesi lama (bersnapshot): pakai snapshot. Sesi baru (snapshot NULL):$frag$;
  v_old_insert text := $frag$  INSERT INTO public.exam_attempts (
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
  RETURNING * INTO v_attempt;$frag$;
  v_new_insert text := $frag$  IF v_reuse_attempt_id IS NOT NULL THEN
    -- Pakai ulang baris sesi kosong yang kedaluwarsa sebagai attempt
    -- baru: timer mulai dari sekarang, soal dipilih ulang di atas.
    UPDATE public.exam_attempts
    SET
      user_id = v_user_id,
      exam_id = p_exam_id,
      score = 0,
      answers = '{}'::jsonb,
      status = 'in_progress',
      correct_count = 0,
      wrong_count = 0,
      total_questions = v_total,
      is_passed = false,
      question_ids = v_question_ids,
      duration_seconds = NULL,
      xp_earned = 0,
      question_snapshot = NULL,
      created_at = pg_catalog.clock_timestamp()
    WHERE id = v_reuse_attempt_id
      AND user_id = v_user_id
      AND status = 'in_progress'
    RETURNING * INTO v_attempt;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Sesi ujian gagal dimulai. Silakan coba lagi.';
    END IF;
  ELSE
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
  END IF;$frag$;
BEGIN
  SELECT pg_get_functiondef(
    'public.start_exam_secure(uuid)'::regprocedure
  )
  INTO v_definition;

  IF position('v_reuse_attempt_id' IN v_definition) > 0 THEN
    RAISE NOTICE
      'start_exam_secure sudah memakai perbaikan sesi kedaluwarsa; dilewati.';
    RETURN;
  END IF;

  IF position(v_old_declare IN v_definition) = 0
     OR position(v_old_resume IN v_definition) = 0
     OR position(v_old_insert IN v_definition) = 0 THEN
    RAISE EXCEPTION
      'Migrasi dibatalkan: fragmen start_exam_secure tidak cocok dengan versi yang diharapkan.';
  END IF;

  -- Setiap fragmen wajib tepat satu kemunculan agar replace() tidak
  -- menyentuh bagian lain fungsi.
  IF position(
       v_old_declare
       IN substring(
         v_definition
         FROM position(v_old_declare IN v_definition)
              + length(v_old_declare)
       )
     ) > 0
     OR position(
       v_old_resume
       IN substring(
         v_definition
         FROM position(v_old_resume IN v_definition)
              + length(v_old_resume)
       )
     ) > 0
     OR position(
       v_old_insert
       IN substring(
         v_definition
         FROM position(v_old_insert IN v_definition)
              + length(v_old_insert)
       )
     ) > 0 THEN
    RAISE EXCEPTION
      'Migrasi dibatalkan: fragmen start_exam_secure muncul lebih dari sekali.';
  END IF;

  v_definition := replace(v_definition, v_old_declare, v_new_declare);
  v_definition := replace(v_definition, v_old_resume, v_new_resume);
  v_definition := replace(v_definition, v_old_insert, v_new_insert);

  EXECUTE v_definition;
END
$migration$;
