-- Perbaikan 15 Des 2026: alias subkueri RPC latihan TKA
-- (q.id di ORDER BY agregat tidak terlihat dari subkueri;
-- latihan gagal dimuat dengan column q.id does not exist).
CREATE OR REPLACE FUNCTION public.get_tka_latihan_set(
  p_title text,
  p_grade integer
)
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

REVOKE ALL ON FUNCTION public.get_tka_latihan_set(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tka_latihan_set(text, integer) TO authenticated;
