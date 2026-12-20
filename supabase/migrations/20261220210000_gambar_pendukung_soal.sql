-- Gambar pendukung soal: admin bisa menempel link gambar per soal
-- (bank soal/paket ujian/TKA di `questions`, checkpoint & evaluasi
-- akhir di `lesson_assessment_questions`), siswa melihatnya di
-- latihan/ujian/checkpoint/review.
--
-- Hemat database: hanya URL teks (maks. 2048) + alt text (maks. 300),
-- bukan berkas/base64. Saat ini 0 soal bergambar, jadi constraint
-- https di bawah tidak menolak data lama mana pun. URL http ditolak
-- karena browser memblokirnya sebagai mixed content di
-- gradeup.web.id (gambar tampak pecah ke siswa).
-- Tidak ada data yang dihapus/diubah; kolom baru nullable.

alter table public.questions
  add column if not exists image_alt text;

alter table public.lesson_assessment_questions
  add column if not exists image_url text,
  add column if not exists image_alt text;

alter table public.adventure_session_questions
  add column if not exists image_alt text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'questions_image_url_https_check') then
    alter table public.questions
      add constraint questions_image_url_https_check
      check (image_url is null or (
        char_length(image_url) <= 2048
        and image_url ~ '^https://[^[:space:]]+$'
      ));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'questions_image_alt_check') then
    alter table public.questions
      add constraint questions_image_alt_check
      check (image_alt is null or (image_url is not null and char_length(image_alt) <= 300));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lesson_assessment_questions_image_url_https_check') then
    alter table public.lesson_assessment_questions
      add constraint lesson_assessment_questions_image_url_https_check
      check (image_url is null or (
        char_length(image_url) <= 2048
        and image_url ~ '^https://[^[:space:]]+$'
      ));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lesson_assessment_questions_image_alt_check') then
    alter table public.lesson_assessment_questions
      add constraint lesson_assessment_questions_image_alt_check
      check (image_alt is null or (image_url is not null and char_length(image_alt) <= 300));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'adventure_session_questions_image_alt_check') then
    alter table public.adventure_session_questions
      add constraint adventure_session_questions_image_alt_check
      check (image_alt is null or (image_url is not null and char_length(image_alt) <= 300));
  end if;
end $$;

comment on column public.questions.image_url is 'URL https gambar pendukung soal (link saja, bukan berkas).';
comment on column public.questions.image_alt is 'Teks alternatif gambar pendukung soal untuk pembaca layar/fallback.';
comment on column public.lesson_assessment_questions.image_url is 'URL https gambar pendukung soal checkpoint/evaluasi akhir (link saja).';
comment on column public.lesson_assessment_questions.image_alt is 'Teks alternatif gambar pendukung soal checkpoint/evaluasi akhir.';

-- start_lesson_assessment: next_question membawa image_url/image_alt
CREATE OR REPLACE FUNCTION public.start_lesson_assessment(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_user_id uuid;
    v_assessment record;
    v_attempt_id uuid;
    v_total integer;
    v_completed integer;
    v_next_question jsonb;
    v_status text;
BEGIN
    -- 1. Pastikan pengguna login
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Silakan login terlebih dahulu.';
    END IF;

    -- 2. Kunci transaksi berdasarkan assessment
    PERFORM pg_advisory_xact_lock(
        hashtext('gradeup_assessment'),
        hashtext(p_assessment_id::text)
    );

    -- 3. Ambil data assessment
    SELECT
        a.id,
        a.lesson_id,
        a.section_id,
        a.assessment_type,
        a.title,
        cl.is_published AS lesson_published,
        m.is_published AS module_published,
        c.status AS course_status,
        COALESCE(c.premium, false) AS is_premium,
        ls.is_published AS section_published
    INTO v_assessment
    FROM public.lesson_assessments a
    JOIN public.course_lessons cl
        ON cl.id = a.lesson_id
    JOIN public.course_modules m
        ON m.id = cl.module_id
    JOIN public.courses c
        ON c.id = m.course_id
    LEFT JOIN public.lesson_sections ls
        ON ls.id = a.section_id
       AND ls.lesson_id = a.lesson_id
    WHERE a.id = p_assessment_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Evaluasi tidak ditemukan.';
    END IF;

    -- 4. Periksa hak akses
    IF NOT public.is_gradeup_admin() THEN

        IF v_assessment.lesson_published IS NOT TRUE
           OR v_assessment.module_published IS NOT TRUE
           OR v_assessment.course_status <> 'Published'
        THEN
            RAISE EXCEPTION 'Materi belum tersedia.';
        END IF;

        IF v_assessment.is_premium THEN
            IF NOT EXISTS (
                SELECT 1
                FROM public.profiles p
                WHERE p.id = v_user_id
                  AND (
                      p.role = 'admin'
                      OR (
                          p.plan = 'Premium' AND p.is_premium = true
                          AND p.premium_until > now()
                      )
                  )
            ) THEN
                RAISE EXCEPTION 'Akses Premium diperlukan.';
            END IF;
        END IF;
    END IF;

    -- 5. Periksa urutan checkpoint
    IF v_assessment.assessment_type = 'checkpoint' THEN

        IF v_assessment.section_published IS NOT TRUE THEN
            RAISE EXCEPTION
                'Bagian materi belum dipublikasikan.';
        END IF;

        -- Semua checkpoint di section sebelumnya
        -- wajib memiliki attempt berstatus completed.
        IF EXISTS (
            SELECT 1
            FROM public.lesson_sections previous_section
            WHERE previous_section.lesson_id =
                  v_assessment.lesson_id
              AND previous_section.is_published = true
              AND previous_section.sort_order < (
                  SELECT current_section.sort_order
                  FROM public.lesson_sections current_section
                  WHERE current_section.id =
                        v_assessment.section_id
              )
              AND EXISTS (
                  SELECT 1
                  FROM public.lesson_assessments previous_assessment
                  WHERE previous_assessment.section_id =
                        previous_section.id
                    AND previous_assessment.assessment_type =
                        'checkpoint'
                    AND NOT EXISTS (
                        SELECT 1
                        FROM public.lesson_assessment_attempts at
                        WHERE at.assessment_id =
                              previous_assessment.id
                          AND at.user_id = v_user_id
                          AND at.status = 'completed'
                    )
              )
        ) THEN
            RAISE EXCEPTION
                'Selesaikan seluruh checkpoint bagian sebelumnya terlebih dahulu.';
        END IF;

    ELSIF v_assessment.assessment_type = 'final' THEN

        -- Seluruh checkpoint di seluruh section
        -- yang dipublikasikan wajib selesai.
        IF EXISTS (
            SELECT 1
            FROM public.lesson_sections section_item
            JOIN public.lesson_assessments checkpoint
                ON checkpoint.section_id = section_item.id
               AND checkpoint.assessment_type = 'checkpoint'
            WHERE section_item.lesson_id =
                  v_assessment.lesson_id
              AND section_item.is_published = true
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.lesson_assessment_attempts at
                  WHERE at.assessment_id = checkpoint.id
                    AND at.user_id = v_user_id
                    AND at.status = 'completed'
              )
        ) THEN
            RAISE EXCEPTION
                'Selesaikan seluruh checkpoint sebelum evaluasi akhir.';
        END IF;

    ELSE
        RAISE EXCEPTION 'Jenis evaluasi tidak valid.';
    END IF;

    -- 6. Hitung jumlah soal
    SELECT COUNT(*)::integer
    INTO v_total
    FROM public.lesson_assessment_questions q
    WHERE q.assessment_id = p_assessment_id;

    IF v_total = 0 THEN
        RAISE EXCEPTION 'Evaluasi belum memiliki soal.';
    END IF;

    -- 7. Buat attempt atau pertahankan attempt lama
    INSERT INTO public.lesson_assessment_attempts (
        user_id,
        assessment_id,
        total_questions
    )
    VALUES (
        v_user_id,
        p_assessment_id,
        v_total
    )
    ON CONFLICT (user_id, assessment_id)
    DO NOTHING;

    -- 8. Ambil attempt siswa
    SELECT
        id,
        status,
        total_questions,
        correct_answers
    INTO
        v_attempt_id,
        v_status,
        v_total,
        v_completed
    FROM public.lesson_assessment_attempts
    WHERE user_id = v_user_id
      AND assessment_id = p_assessment_id
    FOR UPDATE;

    -- 9. Periksa konsistensi jumlah soal
    IF v_total <> (
        SELECT COUNT(*)::integer
        FROM public.lesson_assessment_questions q
        WHERE q.assessment_id = p_assessment_id
    ) THEN
        RAISE EXCEPTION
            'Jumlah soal berubah. Hubungi administrator.';
    END IF;

    -- 10. Ambil soal pertama yang belum dijawab benar
    IF v_status = 'in_progress' THEN
        SELECT jsonb_build_object(
            'id', q.id,
            'question_text', q.question_text,
            'options', q.options,
            'image_url', q.image_url,
            'image_alt', q.image_alt,
            'sort_order', q.sort_order
        )
        INTO v_next_question
        FROM public.lesson_assessment_questions q
        WHERE q.assessment_id = p_assessment_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.lesson_assessment_answers ans
              WHERE ans.attempt_id = v_attempt_id
                AND ans.question_id = q.id
                AND ans.is_correct = true
          )
        ORDER BY q.sort_order, q.created_at, q.id
        LIMIT 1;
    END IF;

    -- 11. Kembalikan progres
    RETURN jsonb_build_object(
        'attempt_id', v_attempt_id,
        'assessment_id', p_assessment_id,
        'status', v_status,
        'total_questions', v_total,
        'correct_answers', v_completed,
        'completed', v_status = 'completed',
        'next_question', v_next_question
    );
END;
$function$;

-- get_lesson_assessment_progress: next_question membawa image_url/image_alt
CREATE OR REPLACE FUNCTION public.get_lesson_assessment_progress(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_user_id uuid;
    v_assessment_id uuid;
    v_attempt record;
    v_assessment record;
    v_next_question jsonb;
    v_section_completed boolean := false;
    v_percentage numeric := 0;
    v_actual_questions integer := 0;
BEGIN
    -- 1. Pastikan pengguna login
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Silakan login terlebih dahulu.';
    END IF;

    -- 2. Ambil assessment_id dari attempt milik pengguna
    SELECT assessment_id
    INTO v_assessment_id
    FROM public.lesson_assessment_attempts
    WHERE id = p_attempt_id
      AND user_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesi pengerjaan tidak ditemukan.';
    END IF;

    -- 3. Sinkronisasi dengan proses start dan submit
    PERFORM pg_advisory_xact_lock(
        hashtext('gradeup_assessment'),
        hashtext(v_assessment_id::text)
    );

    -- 4. Ambil ulang attempt setelah memperoleh lock
    SELECT *
    INTO v_attempt
    FROM public.lesson_assessment_attempts
    WHERE id = p_attempt_id
      AND user_id = v_user_id;

    IF NOT FOUND
       OR v_attempt.assessment_id IS DISTINCT FROM v_assessment_id
    THEN
        RAISE EXCEPTION 'Sesi pengerjaan tidak ditemukan.';
    END IF;

    -- 5. Periksa akses dan publikasi materi
    SELECT
        a.id,
        a.lesson_id,
        a.section_id,
        a.assessment_type,
        a.title,
        cl.is_published AS lesson_published,
        m.is_published AS module_published,
        c.status AS course_status,
        COALESCE(c.premium, false) AS is_premium,
        ls.is_published AS section_published
    INTO v_assessment
    FROM public.lesson_assessments a
    JOIN public.course_lessons cl
        ON cl.id = a.lesson_id
    JOIN public.course_modules m
        ON m.id = cl.module_id
    JOIN public.courses c
        ON c.id = m.course_id
    LEFT JOIN public.lesson_sections ls
        ON ls.id = a.section_id
       AND ls.lesson_id = a.lesson_id
    WHERE a.id = v_assessment_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Evaluasi tidak ditemukan.';
    END IF;

    IF NOT public.is_gradeup_admin() THEN
        IF v_assessment.lesson_published IS NOT TRUE
           OR v_assessment.module_published IS NOT TRUE
           OR v_assessment.course_status <> 'Published'
        THEN
            RAISE EXCEPTION 'Materi tidak tersedia.';
        END IF;

        IF v_assessment.is_premium THEN
            IF NOT EXISTS (
                SELECT 1
                FROM public.profiles p
                WHERE p.id = v_user_id
                  AND (
                      p.role = 'admin'
                      OR (
                          p.plan = 'Premium' AND p.is_premium = true
                          AND p.premium_until > now()
                      )
                  )
            ) THEN
                RAISE EXCEPTION 'Akses Premium diperlukan.';
            END IF;
        END IF;

        IF v_assessment.assessment_type = 'checkpoint'
           AND v_assessment.section_published IS NOT TRUE
        THEN
            RAISE EXCEPTION 'Bagian materi ini tidak tersedia.';
        END IF;
    END IF;

    -- 6. Pastikan jumlah soal tidak berubah
    SELECT COUNT(*)::integer
    INTO v_actual_questions
    FROM public.lesson_assessment_questions
    WHERE assessment_id = v_assessment_id;

    IF v_actual_questions < 1
       OR v_actual_questions <> v_attempt.total_questions
    THEN
        RAISE EXCEPTION 'Struktur soal evaluasi tidak konsisten.';
    END IF;

    -- 7. Hitung jawaban benar
    SELECT COUNT(*)::integer
    INTO v_attempt.correct_answers
    FROM public.lesson_assessment_answers ans
    WHERE ans.attempt_id = p_attempt_id
      AND ans.is_correct = true;

    IF v_attempt.correct_answers > v_attempt.total_questions THEN
        RAISE EXCEPTION 'Data progres evaluasi tidak konsisten.';
    END IF;

    -- 8. Validasi status attempt
    IF v_attempt.status = 'completed'
       AND v_attempt.correct_answers <> v_attempt.total_questions
    THEN
        RAISE EXCEPTION 'Status evaluasi tidak konsisten.';
    END IF;

    IF v_attempt.status = 'in_progress'
       AND v_attempt.correct_answers >= v_attempt.total_questions
    THEN
        RAISE EXCEPTION 'Status evaluasi tidak konsisten.';
    END IF;

    -- 9. Hitung persentase progres
    IF v_attempt.total_questions > 0 THEN
        v_percentage := ROUND(
            (
                v_attempt.correct_answers::numeric
                / v_attempt.total_questions
            ) * 100,
            2
        );
    END IF;

    -- 10. Periksa penyelesaian checkpoint
    IF v_assessment.assessment_type = 'checkpoint' THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.lesson_section_progress sp
            WHERE sp.user_id = v_user_id
              AND sp.section_id = v_assessment.section_id
              AND sp.checkpoint_completed = true
        )
        INTO v_section_completed;
    ELSE
        v_section_completed := v_attempt.status = 'completed';
    END IF;

    -- 11. Ambil soal pertama yang belum dijawab benar
    IF v_attempt.status = 'in_progress' THEN
        SELECT jsonb_build_object(
            'id', q.id,
            'question_text', q.question_text,
            'options', q.options,
            'image_url', q.image_url,
            'image_alt', q.image_alt,
            'sort_order', q.sort_order
        )
        INTO v_next_question
        FROM public.lesson_assessment_questions q
        WHERE q.assessment_id = v_assessment_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.lesson_assessment_answers ans
              WHERE ans.attempt_id = p_attempt_id
                AND ans.question_id = q.id
                AND ans.is_correct = true
          )
        ORDER BY q.sort_order, q.created_at, q.id
        LIMIT 1;
    END IF;

    -- 12. Kembalikan progres tanpa kunci jawaban
    RETURN jsonb_build_object(
        'attempt_id', v_attempt.id,
        'assessment_id', v_attempt.assessment_id,
        'assessment_title', v_assessment.title,
        'assessment_type', v_assessment.assessment_type,
        'status', v_attempt.status,
        'total_questions', v_attempt.total_questions,
        'correct_answers', v_attempt.correct_answers,
        'remaining_questions',
            GREATEST(
                v_attempt.total_questions - v_attempt.correct_answers,
                0
            ),
        'progress_percentage', v_percentage,
        'completed', v_attempt.status = 'completed',
        'section_completed', v_section_completed,
        'next_question', v_next_question
    );
END;
$function$;

-- submit_lesson_assessment_answer: next_question membawa image_url/image_alt
CREATE OR REPLACE FUNCTION public.submit_lesson_assessment_answer(p_attempt_id uuid, p_question_id uuid, p_user_answer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_user_id uuid;
    v_assessment_id uuid;

    v_attempt record;
    v_assessment record;
    v_question record;
    v_previous_answer record;

    v_answer text;
    v_correct boolean;
    v_actual_total integer;
    v_correct_total integer;
    v_next_question jsonb;
    v_completed boolean := false;
    v_all_checkpoints_completed boolean := false;

    v_xp_reward integer := 0;
    v_xp_awarded integer := 0;
    v_xp_transaction_id uuid;
BEGIN
    -- 1. Identitas pengguna
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Silakan login terlebih dahulu.';
    END IF;

    IF p_user_answer IS NULL OR trim(p_user_answer) = '' THEN
        RAISE EXCEPTION 'Pilih jawaban terlebih dahulu.';
    END IF;

    v_answer := upper(trim(p_user_answer));

    -- 2. Ambil assessment_id
    SELECT assessment_id
    INTO v_assessment_id
    FROM public.lesson_assessment_attempts
    WHERE id = p_attempt_id
      AND user_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesi pengerjaan tidak ditemukan.';
    END IF;

    -- 3. Advisory lock
    PERFORM pg_advisory_xact_lock(
        hashtext('gradeup_assessment'),
        hashtext(v_assessment_id::text)
    );

    -- 4. Kunci attempt
    SELECT *
    INTO v_attempt
    FROM public.lesson_assessment_attempts
    WHERE id = p_attempt_id
      AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesi pengerjaan tidak ditemukan.';
    END IF;

    IF v_attempt.assessment_id <> v_assessment_id THEN
        RAISE EXCEPTION 'Data sesi pengerjaan tidak konsisten.';
    END IF;

    IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Evaluasi ini sudah selesai.';
    END IF;

    -- 5. Periksa hak akses kursus dan evaluasi
    SELECT
        a.id,
        a.lesson_id,
        a.section_id,
        a.assessment_type,
        cl.is_published AS lesson_published,
        m.is_published AS module_published,
        c.status AS course_status,
        COALESCE(c.premium, false) AS is_premium,
        ls.is_published AS section_published
    INTO v_assessment
    FROM public.lesson_assessments a
    JOIN public.course_lessons cl
        ON cl.id = a.lesson_id
    JOIN public.course_modules m
        ON m.id = cl.module_id
    JOIN public.courses c
        ON c.id = m.course_id
    LEFT JOIN public.lesson_sections ls
        ON ls.id = a.section_id
       AND ls.lesson_id = a.lesson_id
    WHERE a.id = v_attempt.assessment_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Evaluasi tidak ditemukan.';
    END IF;

    IF NOT public.is_gradeup_admin() THEN
        IF v_assessment.lesson_published IS NOT TRUE
           OR v_assessment.module_published IS NOT TRUE
           OR v_assessment.course_status <> 'Published'
        THEN
            RAISE EXCEPTION 'Materi tidak tersedia.';
        END IF;

        IF v_assessment.is_premium THEN
            IF NOT EXISTS (
                SELECT 1
                FROM public.profiles p
                WHERE p.id = v_user_id
                  AND (
                      p.role = 'admin'
                      OR (
                          p.plan = 'Premium' AND p.is_premium = true
                          AND p.premium_until > now()
                      )
                  )
            ) THEN
                RAISE EXCEPTION 'Akses Premium diperlukan.';
            END IF;
        END IF;
    END IF;

    -- 6. Pastikan section checkpoint dipublikasikan
    IF v_assessment.assessment_type = 'checkpoint'
       AND v_assessment.section_published IS NOT TRUE
    THEN
        RAISE EXCEPTION
            'Bagian materi belum dipublikasikan.';
    END IF;

    -- 7. Pastikan soal termasuk evaluasi ini
    SELECT
        q.id,
        q.assessment_id,
        q.question_text,
        q.options,
        q.correct_answer,
        q.explanation,
        q.sort_order,
        q.created_at
    INTO v_question
    FROM public.lesson_assessment_questions q
    WHERE q.id = p_question_id
      AND q.assessment_id = v_attempt.assessment_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Soal tidak ditemukan dalam evaluasi ini.';
    END IF;

    -- 8. Jawaban yang sudah benar tidak dapat diubah
    SELECT *
    INTO v_previous_answer
    FROM public.lesson_assessment_answers
    WHERE attempt_id = p_attempt_id
      AND question_id = p_question_id;

    IF FOUND AND v_previous_answer.is_correct = true THEN
        RETURN jsonb_build_object(
            'success', true,
            'already_correct', true,
            'is_correct', true,
            'message', 'Soal ini sudah berhasil dijawab sebelumnya.',
            'attempt_count', v_previous_answer.attempt_count,
            'explanation', v_question.explanation
        );
    END IF;

    -- 9. Validasi pilihan jawaban
    IF NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(v_question.options) AS opt
        WHERE upper(trim(opt->>'id')) = v_answer
    ) THEN
        RAISE EXCEPTION 'Pilihan jawaban tidak valid.';
    END IF;

    -- 10. Periksa jumlah soal
    SELECT COUNT(*)::integer
    INTO v_actual_total
    FROM public.lesson_assessment_questions
    WHERE assessment_id = v_attempt.assessment_id;

    IF v_actual_total <> v_attempt.total_questions THEN
        RAISE EXCEPTION
            'Jumlah soal berubah. Evaluasi perlu diperiksa oleh admin.';
    END IF;

    -- 11. Pastikan urutan soal
    IF EXISTS (
        SELECT 1
        FROM public.lesson_assessment_questions earlier
        WHERE earlier.assessment_id = v_attempt.assessment_id
          AND (
              earlier.sort_order,
              earlier.created_at,
              earlier.id
          ) < (
              v_question.sort_order,
              v_question.created_at,
              v_question.id
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.lesson_assessment_answers ans
              WHERE ans.attempt_id = p_attempt_id
                AND ans.question_id = earlier.id
                AND ans.is_correct = true
          )
    ) THEN
        RAISE EXCEPTION
            'Selesaikan soal sebelumnya terlebih dahulu.';
    END IF;

    -- 12. Validasi jawaban
    v_correct :=
        upper(trim(v_question.correct_answer)) = v_answer;

    -- 13. Simpan jawaban
    INSERT INTO public.lesson_assessment_answers (
        attempt_id,
        question_id,
        user_answer,
        is_correct,
        attempt_count,
        answered_at
    )
    VALUES (
        p_attempt_id,
        p_question_id,
        v_answer,
        v_correct,
        1,
        now()
    )
    ON CONFLICT (attempt_id, question_id)
    DO UPDATE SET
        user_answer = EXCLUDED.user_answer,
        is_correct = EXCLUDED.is_correct,
        attempt_count =
            public.lesson_assessment_answers.attempt_count + 1,
        answered_at = now(),
        updated_at = now()
    WHERE public.lesson_assessment_answers.is_correct = false;

    -- 14. Hitung jawaban benar
    SELECT COUNT(*)::integer
    INTO v_correct_total
    FROM public.lesson_assessment_answers
    WHERE attempt_id = p_attempt_id
      AND is_correct = true;

    v_completed := v_correct_total = v_actual_total;

    -- 15. Perbarui progres attempt
    UPDATE public.lesson_assessment_attempts
    SET
        correct_answers = v_correct_total,
        status = CASE
            WHEN v_completed THEN 'completed'
            ELSE 'in_progress'
        END,
        completed_at = CASE
            WHEN v_completed THEN now()
            ELSE NULL
        END,
        updated_at = now()
    WHERE id = p_attempt_id;

    -- 16. Hitung penyelesaian SELURUH checkpoint section
    IF v_completed
       AND v_assessment.assessment_type = 'checkpoint'
    THEN
        SELECT NOT EXISTS (
            SELECT 1
            FROM public.lesson_assessments a
            WHERE a.section_id = v_assessment.section_id
              AND a.assessment_type = 'checkpoint'
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.lesson_assessment_attempts at
                  WHERE at.assessment_id = a.id
                    AND at.user_id = v_user_id
                    AND at.status = 'completed'
              )
        )
        INTO v_all_checkpoints_completed;

        INSERT INTO public.lesson_section_progress (
            user_id,
            section_id,
            is_completed,
            checkpoint_completed,
            completed_at
        )
        VALUES (
            v_user_id,
            v_assessment.section_id,
            v_all_checkpoints_completed,
            v_all_checkpoints_completed,
            CASE
                WHEN v_all_checkpoints_completed THEN now()
                ELSE NULL
            END
        )
        ON CONFLICT (user_id, section_id)
        DO UPDATE SET
            is_completed = v_all_checkpoints_completed,
            checkpoint_completed = v_all_checkpoints_completed,
            completed_at = CASE
                WHEN v_all_checkpoints_completed THEN
                    COALESCE(
                        public.lesson_section_progress.completed_at,
                        now()
                    )
                ELSE NULL
            END,
            updated_at = now();
    END IF;

    -- 17. PEMBERIAN XP SETELAH EVALUASI AKHIR SELESAI
    IF v_completed
       AND v_assessment.assessment_type = 'final'
    THEN
        SELECT COALESCE(xp_reward, 0)
        INTO v_xp_reward
        FROM public.course_lessons
        WHERE id = v_assessment.lesson_id;

        INSERT INTO public.lesson_progress (
            user_id,
            lesson_id,
            is_completed,
            completed_at,
            xp_awarded
        )
        VALUES (
            v_user_id,
            v_assessment.lesson_id,
            true,
            now(),
            0
        )
        ON CONFLICT (user_id, lesson_id)
        DO UPDATE SET
            is_completed = true,
            completed_at = COALESCE(
                public.lesson_progress.completed_at,
                now()
            ),
            updated_at = now();

        IF v_xp_reward > 0 THEN
            INSERT INTO public.xp_transactions (
                user_id,
                lesson_id,
                amount,
                source,
                description
            )
            VALUES (
                v_user_id,
                v_assessment.lesson_id,
                v_xp_reward,
                'lesson_completion',
                'XP penyelesaian sesi: ' || v_assessment.lesson_id::text
            )
            ON CONFLICT (user_id, lesson_id, source)
            DO NOTHING
            RETURNING id INTO v_xp_transaction_id;

            IF v_xp_transaction_id IS NOT NULL THEN
                v_xp_awarded := v_xp_reward;
            ELSE
                SELECT amount
                INTO v_xp_awarded
                FROM public.xp_transactions
                WHERE user_id = v_user_id
                  AND lesson_id = v_assessment.lesson_id
                  AND source = 'lesson_completion';
            END IF;

            UPDATE public.lesson_progress
            SET
                xp_awarded = COALESCE(v_xp_awarded, 0),
                updated_at = now()
            WHERE user_id = v_user_id
              AND lesson_id = v_assessment.lesson_id;
        END IF;
    END IF;

    -- 18. Ambil soal berikutnya tanpa kunci jawaban
    IF v_correct AND NOT v_completed THEN
        SELECT jsonb_build_object(
            'id', q.id,
            'question_text', q.question_text,
            'options', q.options,
            'image_url', q.image_url,
            'image_alt', q.image_alt,
            'sort_order', q.sort_order
        )
        INTO v_next_question
        FROM public.lesson_assessment_questions q
        WHERE q.assessment_id = v_attempt.assessment_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.lesson_assessment_answers ans
              WHERE ans.attempt_id = p_attempt_id
                AND ans.question_id = q.id
                AND ans.is_correct = true
          )
        ORDER BY q.sort_order, q.created_at, q.id
        LIMIT 1;
    END IF;

    -- 19. Hasil untuk aplikasi
    RETURN jsonb_build_object(
        'success', true,
        'is_correct', v_correct,
        'already_correct', false,
        'message', CASE
            WHEN v_correct THEN 'Jawaban benar!'
            ELSE 'Jawaban belum tepat. Silakan coba kembali.'
        END,
        'attempt_count', COALESCE(
            (
                SELECT ans.attempt_count
                FROM public.lesson_assessment_answers ans
                WHERE ans.attempt_id = p_attempt_id
                  AND ans.question_id = p_question_id
            ),
            0
        ),
        'explanation', CASE
            WHEN v_correct THEN v_question.explanation
            ELSE NULL
        END,
        'correct_answers', v_correct_total,
        'total_questions', v_actual_total,
        'completed', v_completed,
        'next_question', v_next_question,
        'xp_awarded', v_xp_awarded
    );
END;
$function$;

-- exam_attempt_questions_jsonb: image_alt dari bank soal
CREATE OR REPLACE FUNCTION public.exam_attempt_questions_jsonb(p_question_snapshot jsonb, p_question_ids jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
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
          'image_alt', q.image_alt,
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

-- get_exam_attempt_review: review hasil kini mengembalikan
-- image_url/image_alt (snapshot lama tanpa gambar jatuh ke bank
-- soal live). Tipe return berubah, jadi fungsi di-drop lalu dibuat
-- ulang persis sama + dua kolom baru; izin dipasang ulang hanya
-- untuk authenticated/service_role (sebelumnya PUBLIC ikut punya
-- EXECUTE; fungsi tetap menolak anon lewat auth.uid()).
drop function if exists public.get_exam_attempt_review(uuid);
CREATE OR REPLACE FUNCTION public.get_exam_attempt_review(p_attempt_id uuid)
 RETURNS TABLE(question_id uuid, category text, question_text text, options jsonb, correct_answer text, explanation text, user_answer text, question_type text, level smallint, indicator text, statements jsonb, correct_answers jsonb, image_url text, image_alt text)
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
        v_item->'correct_answers',
        COALESCE(
          v_item->>'image_url',
          (SELECT q.image_url FROM public.questions q WHERE q.id = v_question_id)
        ),
        COALESCE(
          v_item->>'image_alt',
          (SELECT q.image_alt FROM public.questions q WHERE q.id = v_question_id)
        );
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
    q.correct_answers,
    q.image_url,
    q.image_alt
  FROM jsonb_array_elements(v_question_ids)
    WITH ORDINALITY AS ids(value, ordinality)
  LEFT JOIN public.questions AS q
    ON q.id::text = ids.value #>> '{}'
  ORDER BY ids.ordinality;

END;
$function$;
revoke all on function public.get_exam_attempt_review(uuid) from public, anon;
grant execute on function public.get_exam_attempt_review(uuid) to authenticated, service_role;

-- start_exam_secure: image_alt mengikuti logika image_url (snapshot lama jatuh ke bank soal)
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
     AND v_exam.category NOT LIKE 'TKA %'
     AND v_profile.grade IS DISTINCT FROM v_exam.grade THEN
    RAISE EXCEPTION 'Paket ujian ini tidak sesuai dengan kelas pada profil Anda.';
  END IF;

  IF v_exam.premium IS TRUE
     AND NOT (v_exam.category LIKE 'TKA %'
              AND v_exam.type = 'Tryout'
              AND v_exam.title LIKE '%— ANCHOR')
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
            END,
          'image_alt',
            CASE
              WHEN item.value ? 'image_alt'
                THEN item.value->'image_alt'
              ELSE pg_catalog.to_jsonb(q.image_alt)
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
            'image_url', item.value->'image_url',
            'image_alt', item.value->'image_alt'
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
        'image_url', selected.image_url,
        'image_alt', selected.image_alt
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
      q.image_alt,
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

-- get_tka_latihan_set: image_alt
CREATE OR REPLACE FUNCTION public.get_tka_latihan_set(p_title text, p_grade integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_pkg_id uuid;
  v_premium boolean;
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT p.id, p.premium INTO v_pkg_id, v_premium
  FROM public.exam_packages p
  WHERE p.title = p_title
    AND p.type = 'Latihan'
    AND p.title LIKE 'Latihan TKA%'
    AND p.category LIKE 'TKA %'
    AND p.grade = p_grade
    AND p.is_active IS TRUE
    AND p.is_published IS TRUE
    AND p.status = 'Published'
  LIMIT 1;

  IF v_pkg_id IS NULL THEN
    RETURN jsonb_build_object(
      'package_id', NULL,
      'title', p_title,
      'questions', '[]'::jsonb
    );
  END IF;

  IF v_premium IS TRUE
     AND p_title NOT IN (
       'Latihan TKA: Pecahan Senilai — Mudah',
       'Latihan TKA P1: Pecahan Senilai — Mudah',
       'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut',
       'Latihan TKA SMP Matematika T01 Mudah: Bilangan Real dan Perbandingan',
       'Latihan TKA SMP BI B01 Mudah: Mangrove, Benteng Alami Pesisir',
       'Latihan TKA SMA Matematika M01 Bilangan Real dan Operasinya — Mudah',
       'Latihan TKA SMA Bahasa Indonesia B01 Mangrove, Benteng Pesisir Nusantara — Mudah',
       'Latihan TKA SMA Bahasa Inggris E01 The Old Library on the Hill — Mudah'
     )
     AND NOT EXISTS (
       SELECT 1
       FROM public.profiles pr
       WHERE pr.id = auth.uid()
         AND (
           pr.role = 'admin'
           OR (
             pr.plan = 'Premium'
             AND pr.is_premium IS TRUE
             AND pr.premium_until > pg_catalog.now()
           )
         )
     )
  THEN
    RAISE EXCEPTION 'Latihan ini khusus Premium. Aktifkan Premium untuk membuka semua set latihan TKA.';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(item ORDER BY qid),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT q.id AS qid,
      pg_catalog.jsonb_build_object(
        'id', q.id,
        'category', q.category,
        'grade', q.grade,
        'question_text', q.question_text,
        'options', q.options,
        'image_url', q.image_url,
        'image_alt', q.image_alt,
        'question_type', q.question_type,
        'level', q.level,
        'indicator', q.indicator,
        'statements', q.statements,
        'correct_answers', q.correct_answers,
        'correct_answer', q.correct_answer,
        'explanation', q.explanation
      ) AS item
    FROM public.questions q
    WHERE q.exam_package_id = v_pkg_id
  ) s;

  RETURN jsonb_build_object(
    'package_id', v_pkg_id,
    'title', p_title,
    'questions', v_rows
  );
END;
$function$;

-- get_tka_practice_questions: image_alt (dua cabang)
CREATE OR REPLACE FUNCTION public.get_tka_practice_questions(p_category text DEFAULT 'Matematika'::text, p_grade integer DEFAULT 6, p_limit integer DEFAULT 10)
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
        'image_alt', q.image_alt,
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
        'image_alt', q.image_alt,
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

-- get_my_wrong_questions: image_alt (snapshot + bank soal)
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
      item->>'image_alt' as image_alt,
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
      q.image_alt,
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
          'image_alt', w.image_alt,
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

-- start_adventure_secure: image_alt disalin dari bank soal
CREATE OR REPLACE FUNCTION public.start_adventure_secure(p_grade integer, p_category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_session_id uuid;
  v_question_count integer;
  v_first_question jsonb;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  IF p_grade NOT BETWEEN 1 AND 12
     OR p_category IS NULL
     OR btrim(p_category) = '' THEN
    RAISE EXCEPTION 'Pilihan kelas atau mata pelajaran tidak valid.';
  END IF;

  SELECT count(*)
  INTO v_question_count
  FROM public.questions q
  WHERE q.grade = p_grade
    AND q.category = p_category
    AND q.question_text IS NOT NULL
    AND jsonb_typeof(q.options) = 'array'
    AND btrim(q.correct_answer) <> '';

  IF v_question_count < 25 THEN
    RAISE EXCEPTION 'Soal belum mencukupi. Dibutuhkan 25 soal.';
  END IF;

  -- Buat sesi baru tanpa menghapus sesi sebelumnya.
  INSERT INTO public.adventure_sessions (
    user_id,
    grade,
    category
  )
  VALUES (
    v_user_id,
    p_grade,
    p_category
  )
  RETURNING id INTO v_session_id;

  -- Ambil 25 soal secara acak.
  INSERT INTO public.adventure_session_questions (
    session_id,
    source_question_id,
    question_order,
    question_text,
    options,
    correct_answer,
    explanation,
    image_url,
    image_alt
  )
  SELECT
    v_session_id,
    selected.id,
    row_number() OVER (ORDER BY selected.random_order)::integer,
    selected.question_text,
    selected.options,
    selected.correct_answer,
    selected.explanation,
    selected.image_url,
    selected.image_alt
  FROM (
    SELECT
      q.id,
      q.question_text,
      q.options,
      q.correct_answer,
      q.explanation,
      q.image_url,
      q.image_alt,
      random() AS random_order
    FROM public.questions q
    WHERE q.grade = p_grade
      AND q.category = p_category
      AND q.question_text IS NOT NULL
      AND jsonb_typeof(q.options) = 'array'
      AND btrim(q.correct_answer) <> ''
    ORDER BY random()
    LIMIT 25
  ) selected;

  SELECT jsonb_build_object(
    'question_order', question_order,
    'question_text', question_text,
    'options', options,
    'image_url', image_url,
    'image_alt', image_alt,
    'checkpoint', ((question_order - 1) / 5) + 1
  )
  INTO v_first_question
  FROM public.adventure_session_questions
  WHERE session_id = v_session_id
    AND question_order = 1;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session_id,
    'total_questions', 25,
    'total_checkpoints', 5,
    'question', v_first_question
  );
END;
$function$;

-- answer_adventure_question_secure: soal berikutnya membawa image_alt
CREATE OR REPLACE FUNCTION public.answer_adventure_question_secure(p_session_id uuid, p_question_order integer, p_answer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_session public.adventure_sessions%ROWTYPE;
  v_question public.adventure_session_questions%ROWTYPE;
  v_next_question jsonb;
  v_is_correct boolean;
  v_correct_count integer;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  IF p_session_id IS NULL
     OR p_question_order NOT BETWEEN 1 AND 25
     OR p_answer IS NULL
     OR btrim(p_answer) = '' THEN
    RAISE EXCEPTION 'Data jawaban tidak valid.';
  END IF;

  SELECT *
  INTO v_session
  FROM public.adventure_sessions
  WHERE id = p_session_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi tidak ditemukan atau sudah berakhir.';
  END IF;

  IF v_session.expires_at <= now() THEN
    DELETE FROM public.adventure_sessions
    WHERE id = p_session_id
      AND user_id = v_user_id;

    RETURN jsonb_build_object(
      'success', false,
      'expired', true,
      'message', 'Sesi petualangan telah berakhir.'
    );
  END IF;

  IF p_question_order <> v_session.current_question_order THEN
    RAISE EXCEPTION 'Urutan soal tidak valid.';
  END IF;

  SELECT *
  INTO v_question
  FROM public.adventure_session_questions
  WHERE session_id = p_session_id
    AND question_order = p_question_order
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Soal tidak ditemukan.';
  END IF;

  IF v_question.answered_at IS NOT NULL THEN
    RAISE EXCEPTION 'Soal ini sudah dijawab.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_question.options) AS opt
    WHERE upper(opt->>'id') = upper(btrim(p_answer))
  ) THEN
    RAISE EXCEPTION 'Pilihan jawaban tidak tersedia.';
  END IF;

  v_is_correct :=
    upper(btrim(v_question.correct_answer)) =
    upper(btrim(p_answer));

  UPDATE public.adventure_session_questions
  SET
    user_answer = upper(btrim(p_answer)),
    is_correct = v_is_correct,
    answered_at = now()
  WHERE id = v_question.id;

  SELECT count(*) FILTER (WHERE is_correct IS TRUE)
  INTO v_correct_count
  FROM public.adventure_session_questions
  WHERE session_id = p_session_id;

  IF p_question_order = 25 THEN
    DELETE FROM public.adventure_sessions
    WHERE id = p_session_id
      AND user_id = v_user_id;

    RETURN jsonb_build_object(
      'success', true,
      'completed', true,
      'correct', v_is_correct,
      'correct_answer', v_question.correct_answer,
      'explanation', v_question.explanation,
      'correct_count', v_correct_count,
      'wrong_count', 25 - v_correct_count,
      'total_questions', 25,
      'score', v_correct_count * 4
    );
  END IF;

  UPDATE public.adventure_sessions
  SET current_question_order = current_question_order + 1
  WHERE id = p_session_id
    AND user_id = v_user_id;

  SELECT jsonb_build_object(
    'question_order', question_order,
    'question_text', question_text,
    'options', options,
    'image_url', image_url,
    'image_alt', image_alt,
    'checkpoint', ((question_order - 1) / 5) + 1
  )
  INTO v_next_question
  FROM public.adventure_session_questions
  WHERE session_id = p_session_id
    AND question_order = p_question_order + 1;

  RETURN jsonb_build_object(
    'success', true,
    'completed', false,
    'correct', v_is_correct,
    'correct_answer', v_question.correct_answer,
    'explanation', v_question.explanation,
    'correct_count', v_correct_count,
    'question', v_next_question
  );
END;
$function$;
