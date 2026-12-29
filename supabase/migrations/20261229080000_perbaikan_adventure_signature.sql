-- Perbaikan keamanan 29 Des 2026 (perintah pemilik):
-- H1 Adventure: soal hanya dari paket terbit yang berhak diakses
--    (Free non-Premium, Premium bila berhak), grade dikunci ke profil,
--    maks. 3 sesi aktif per pengguna, validasi ulang hak saat menjawab.
-- NV2: signature callback Duitku tidak pernah disimpan (Edge Function
--    membuangnya, RPC membuang lagi), signature lama yang tersimpan
--    dibersihkan dari raw_response (baris transaksi tidak dihapus).
-- NV1 terverifikasi aman live (grant UPDATE profiles per kolom aman),
--    tidak ada perubahan skema untuk NV1.

BEGIN;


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
  v_profile record;
  v_is_admin boolean := false;
  v_is_premium boolean := false;
  v_active_sessions integer;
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

  SELECT pr.role, pr.plan, pr.is_premium, pr.premium_until, pr.grade
    INTO v_profile
    FROM public.profiles pr
   WHERE pr.id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil tidak ditemukan.';
  END IF;
  v_is_admin := lower(coalesce(v_profile.role,'')) = 'admin';
  v_is_premium := v_is_admin OR (
    v_profile.plan = 'Premium'
    AND v_profile.is_premium IS TRUE
    AND v_profile.premium_until > pg_catalog.now()
  );

  -- Kelas dikunci ke kelas profil (admin bebas).
  IF NOT v_is_admin THEN
    IF v_profile.grade IS NULL THEN
      RAISE EXCEPTION 'Isi jenjang dan kelas di profil dulu untuk bermain Adventure.';
    END IF;
    IF p_grade <> v_profile.grade THEN
      RAISE EXCEPTION 'Adventure hanya tersedia untuk kelas profilmu.';
    END IF;
  END IF;

  -- Satu pengguna tidak bisa membanjiri sesi (termasuk burst paralel).
  PERFORM pg_catalog.pg_advisory_xact_lock(721043, pg_catalog.hashtext(v_user_id::text));
  DELETE FROM public.adventure_sessions
   WHERE user_id = v_user_id AND expires_at <= pg_catalog.now();
  SELECT count(*) INTO v_active_sessions
    FROM public.adventure_sessions
   WHERE user_id = v_user_id;
  IF v_active_sessions >= 3 THEN
    RAISE EXCEPTION 'Terlalu banyak sesi Adventure aktif. Selesaikan sesi yang berjalan dulu.';
  END IF;

  -- Soal HANYA dari paket terbit yang berhak diakses:
  -- Free = paket non-Premium, Premium/admin = semua paket terbit.
  SELECT count(*)
  INTO v_question_count
  FROM public.questions q
  JOIN public.exam_packages p ON p.id = q.exam_package_id
  WHERE q.grade = p_grade
    AND q.category = p_category
    AND p.grade = p_grade
    AND p.is_active IS TRUE
    AND p.is_published IS TRUE
    AND p.status = 'Published'
    AND (v_is_premium OR p.premium IS NOT TRUE)
    AND q.question_text IS NOT NULL
    AND jsonb_typeof(q.options) = 'array'
    AND btrim(q.correct_answer) <> '';

  IF v_question_count < 25 THEN
    IF v_is_premium THEN
      RAISE EXCEPTION 'Soal belum mencukupi. Dibutuhkan 25 soal.';
    ELSE
      RAISE EXCEPTION 'Adventure mata pelajaran ini khusus Premium. Siswa Free hanya bisa memainkan soal dari paket gratis.';
    END IF;
  END IF;

  INSERT INTO public.adventure_sessions (user_id, grade, category)
  VALUES (v_user_id, p_grade, p_category)
  RETURNING id INTO v_session_id;

  INSERT INTO public.adventure_session_questions (
    session_id, source_question_id, question_order, question_text,
    options, correct_answer, explanation, image_url, image_alt
  )
  SELECT
    v_session_id, selected.id,
    row_number() OVER (ORDER BY selected.random_order)::integer,
    selected.question_text, selected.options, selected.correct_answer,
    selected.explanation, selected.image_url, selected.image_alt
  FROM (
    SELECT q.id, q.question_text, q.options, q.correct_answer,
           q.explanation, q.image_url, q.image_alt,
           random() AS random_order
    FROM public.questions q
    JOIN public.exam_packages p ON p.id = q.exam_package_id
    WHERE q.grade = p_grade
      AND q.category = p_category
      AND p.grade = p_grade
      AND p.is_active IS TRUE
      AND p.is_published IS TRUE
      AND p.status = 'Published'
      AND (v_is_premium OR p.premium IS NOT TRUE)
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
  WHERE session_id = v_session_id AND question_order = 1;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session_id,
    'total_questions', 25,
    'total_checkpoints', 5,
    'question', v_first_question
  );
END;
$function$;


CREATE OR REPLACE FUNCTION public.get_adventure_subjects(p_grade integer)
 RETURNS TABLE(category text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_profile record;
  v_is_admin boolean := false;
  v_is_premium boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  SELECT pr.role, pr.plan, pr.is_premium, pr.premium_until, pr.grade
    INTO v_profile
    FROM public.profiles pr
   WHERE pr.id = auth.uid();
  IF NOT FOUND THEN
    RETURN;
  END IF;
  v_is_admin := lower(coalesce(v_profile.role,'')) = 'admin';
  v_is_premium := v_is_admin OR (
    v_profile.plan = 'Premium'
    AND v_profile.is_premium IS TRUE
    AND v_profile.premium_until > pg_catalog.now()
  );
  IF NOT v_is_admin AND (v_profile.grade IS NULL OR p_grade <> v_profile.grade) THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT q.category
  FROM public.questions q
  JOIN public.exam_packages p ON p.id = q.exam_package_id
  WHERE q.grade = p_grade
    AND p.grade = p_grade
    AND p.is_active IS TRUE
    AND p.is_published IS TRUE
    AND p.status = 'Published'
    AND (v_is_premium OR p.premium IS NOT TRUE)
    AND q.category IS NOT NULL
    AND btrim(q.category) <> ''
    AND q.question_text IS NOT NULL
    AND jsonb_typeof(q.options) = 'array'
    AND btrim(q.correct_answer) <> ''
  GROUP BY q.category
  HAVING count(*) >= 25
  ORDER BY q.category;
END;
$function$;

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

  -- Validasi ulang hak: sesi lama (sebelum perbaikan) atau Premium yang
  -- sudah habis tidak boleh melanjutkan soal di luar haknya.
  DECLARE
    v_profile record;
    v_is_admin boolean := false;
    v_is_premium boolean := false;
  BEGIN
    SELECT pr.role, pr.plan, pr.is_premium, pr.premium_until, pr.grade
      INTO v_profile
      FROM public.profiles pr
     WHERE pr.id = v_user_id;
    v_is_admin := FOUND AND lower(coalesce(v_profile.role,'')) = 'admin';
    v_is_premium := v_is_admin OR (
      FOUND
      AND v_profile.plan = 'Premium'
      AND v_profile.is_premium IS TRUE
      AND v_profile.premium_until > pg_catalog.now()
    );
    IF NOT v_is_admin AND (
         v_profile.grade IS NULL
         OR v_session.grade <> v_profile.grade
         OR (NOT v_is_premium AND EXISTS (
              SELECT 1
              FROM public.adventure_session_questions sq
              LEFT JOIN public.questions q ON q.id = sq.source_question_id
              LEFT JOIN public.exam_packages p ON p.id = q.exam_package_id
              WHERE sq.session_id = p_session_id
                AND (p.id IS NULL
                     OR p.is_active IS NOT TRUE
                     OR p.is_published IS NOT TRUE
                     OR p.status <> 'Published'
                     OR p.premium IS TRUE)
            ))
       ) THEN
      DELETE FROM public.adventure_sessions
      WHERE id = p_session_id AND user_id = v_user_id;
      RETURN jsonb_build_object(
        'success', false,
        'expired', true,
        'message', 'Sesi petualangan ini sudah tidak berlaku. Mulai sesi baru ya.'
      );
    END IF;
  END;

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
$function$
;

CREATE OR REPLACE FUNCTION public.process_duitku_callback(p_invoice_number text, p_provider_transaction_id text, p_gross_amount numeric, p_payment_method text, p_result_code text, p_reference text, p_raw_response jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_transaction record;
  v_payment record;
  v_result jsonb;
  v_user_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Signature callback tidak pernah disimpan: signature Duitku tidak
  -- mengikat resultCode, menyimpannya membuka replay callback.
  p_raw_response := COALESCE(p_raw_response, '{}'::jsonb) - 'signature';

  IF NULLIF(btrim(p_invoice_number), '') IS NULL
     OR p_gross_amount IS NULL
     OR p_gross_amount <= 0
     OR p_result_code IS NULL THEN
    RAISE EXCEPTION 'Invalid callback parameters';
  END IF;

  -- Ambil transaksi awal.
  SELECT *
  INTO v_transaction
  FROM public.transactions
  WHERE invoice_number = btrim(p_invoice_number)
    AND payment_provider = 'duitku';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  -- Validasi nominal pembayaran akhir setelah diskon.
  IF v_transaction.amount IS DISTINCT FROM p_gross_amount THEN
    RAISE EXCEPTION 'Payment amount mismatch';
  END IF;

  -- PENANGANAN TRANSAKSI YANG SUDAH DIANONIMKAN.
  IF v_transaction.paid_at IS NOT NULL
     AND v_transaction.user_id IS NULL THEN

    SELECT *
    INTO v_payment
    FROM public.payment_transactions
    WHERE merchant_order_id = btrim(p_invoice_number)
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Payment detail not found';
    END IF;

    IF v_payment.amount IS DISTINCT FROM p_gross_amount THEN
      RAISE EXCEPTION 'Payment detail amount mismatch';
    END IF;

    -- Callback sukses: akui sebagai sudah diproses.
    IF p_result_code = '00' THEN

      UPDATE public.payment_transactions
      SET
        status = 'success',
        reference = COALESCE(p_reference, reference),
        raw_response = COALESCE(p_raw_response, '{}'::jsonb),
        updated_at = pg_catalog.now()
      WHERE id = v_payment.id;

      RETURN pg_catalog.jsonb_build_object(
        'success', true,
        'already_processed', true,
        'anonymized', true,
        'callback_processed', true,
        'invoice_number', p_invoice_number
      );
    END IF;

    -- Callback gagal tidak boleh mengubah transaksi yang sudah lunas.
    IF p_result_code = '01' THEN
      RETURN pg_catalog.jsonb_build_object(
        'success', true,
        'already_processed', true,
        'anonymized', true,
        'failure_ignored', true,
        'invoice_number', p_invoice_number
      );
    END IF;

    -- Status lain tidak boleh mengubah status menjadi success.
    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'already_processed', true,
      'anonymized', true,
      'status_unchanged', true,
      'invoice_number', p_invoice_number
    );
  END IF;

  v_user_id := v_transaction.user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Transaction has no user';
  END IF;

  -- Lock bersama dengan reservasi, finalisasi,
  -- dan pemrosesan pembayaran.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    721041,
    pg_catalog.hashtext(v_user_id::text)
  );

  -- Ambil ulang transaksi setelah lock.
  SELECT *
  INTO v_transaction
  FROM public.transactions
  WHERE invoice_number = btrim(p_invoice_number)
    AND payment_provider = 'duitku'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  IF v_transaction.user_id IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Transaction owner changed';
  END IF;

  IF v_transaction.amount IS DISTINCT FROM p_gross_amount THEN
    RAISE EXCEPTION 'Payment amount mismatch';
  END IF;

  -- Kunci detail pembayaran.
  SELECT *
  INTO v_payment
  FROM public.payment_transactions
  WHERE merchant_order_id = btrim(p_invoice_number)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment detail not found';
  END IF;

  IF v_payment.amount IS DISTINCT FROM p_gross_amount THEN
    RAISE EXCEPTION 'Payment detail amount mismatch';
  END IF;

  IF v_payment.user_id IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Payment owner mismatch';
  END IF;

  -- CALLBACK BERHASIL.
  IF p_result_code = '00' THEN

    IF v_transaction.paid_at IS NULL THEN
      v_result := public.process_duitku_payment(
        p_invoice_number,
        p_provider_transaction_id,
        p_gross_amount,
        p_payment_method
      );
    ELSE
      v_result := pg_catalog.jsonb_build_object(
        'success', true,
        'already_processed', true,
        'invoice_number', p_invoice_number
      );
    END IF;

    UPDATE public.payment_transactions
    SET
      status = 'success',
      payment_method = COALESCE(
        NULLIF(btrim(p_payment_method), ''),
        payment_method
      ),
      reference = COALESCE(p_reference, reference),
      raw_response = COALESCE(p_raw_response, '{}'::jsonb),
      updated_at = pg_catalog.now()
    WHERE id = v_payment.id;

    RETURN v_result || pg_catalog.jsonb_build_object(
      'callback_processed', true
    );
  END IF;

  -- CALLBACK GAGAL.
  IF p_result_code = '01' THEN

    IF v_transaction.paid_at IS NOT NULL
       OR lower(COALESCE(v_transaction.status, ''))
          IN ('settlement', 'success', 'paid', 'completed') THEN

      RETURN pg_catalog.jsonb_build_object(
        'success', true,
        'already_processed', true,
        'failure_ignored', true,
        'invoice_number', p_invoice_number
      );
    END IF;

    IF COALESCE(v_transaction.status, '') = 'pending' THEN

      UPDATE public.transactions
      SET status = 'failed'
      WHERE id = v_transaction.id
        AND paid_at IS NULL;

      UPDATE public.payment_transactions
      SET
        status = 'failed',
        reference = COALESCE(p_reference, reference),
        raw_response = COALESCE(p_raw_response, '{}'::jsonb),
        updated_at = pg_catalog.now()
      WHERE id = v_payment.id
        AND status = 'pending';
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'failed', true,
      'invoice_number', p_invoice_number
    );
  END IF;

  -- STATUS LAIN: tetap pending.
  UPDATE public.payment_transactions
  SET
    reference = COALESCE(p_reference, reference),
    raw_response = COALESCE(p_raw_response, '{}'::jsonb),
    updated_at = pg_catalog.now()
  WHERE id = v_payment.id
    AND status = 'pending';

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'pending', true,
    'invoice_number', p_invoice_number
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.finalize_duitku_transaction(p_user_id uuid, p_merchant_order_id text, p_payment_url text, p_reference text, p_raw_response jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_transaction_id uuid;
  v_payment_transaction_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  p_raw_response := COALESCE(p_raw_response, '{}'::jsonb) - 'signature';

  IF p_user_id IS NULL
     OR NULLIF(btrim(p_merchant_order_id), '') IS NULL
     OR NULLIF(btrim(p_payment_url), '') IS NULL THEN
    RAISE EXCEPTION 'Invalid finalize parameters';
  END IF;

  -- Gunakan lock yang sama dengan reservasi.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    721041,
    pg_catalog.hashtext(p_user_id::text)
  );

  -- Pastikan transaksi masih milik pengguna dan pending.
  SELECT id
  INTO v_transaction_id
  FROM public.transactions
  WHERE invoice_number = btrim(p_merchant_order_id)
    AND payment_provider = 'duitku'
    AND user_id = p_user_id
    AND status = 'pending'
    AND paid_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending transaction not found';
  END IF;

  SELECT id
  INTO v_payment_transaction_id
  FROM public.payment_transactions
  WHERE merchant_order_id = btrim(p_merchant_order_id)
    AND user_id = p_user_id
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending payment detail not found';
  END IF;

  UPDATE public.payment_transactions
  SET
    payment_url = btrim(p_payment_url),
    reference = p_reference,
    raw_response = COALESCE(p_raw_response, '{}'::jsonb),
    updated_at = pg_catalog.now()
  WHERE id = v_payment_transaction_id;

  UPDATE public.transactions
  SET
    metadata = metadata || pg_catalog.jsonb_build_object(
      'reference', p_reference,
      'reservation_status', 'invoice_created'
    )
  WHERE id = v_transaction_id;

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'finalized', true,
    'merchant_order_id', btrim(p_merchant_order_id)
  );
END;
$function$
;

-- Bersihkan signature yang sudah tersimpan sebelumnya.
UPDATE public.payment_transactions
   SET raw_response = raw_response - 'signature'
 WHERE raw_response ? 'signature';

COMMIT;
