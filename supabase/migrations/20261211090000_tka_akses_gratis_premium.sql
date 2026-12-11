-- ============================================================
-- Migrasi: akses Gratis/Premium portal TKA (keputusan harga
-- user 2026-12-11) — konsolidasi PR #132 tahap 2.
-- Salinan untuk eksekutor SQL: tahap-2/sql/06-akses-gratis-premium.sql
-- (jalankan sesudah SQL 01-05, sebelum merge/deploy PR #132).
-- Idempoten: aman dijalankan ulang.
--
-- Aturan: tiap mata pelajaran 1 set latihan GRATIS + 1 tryout
-- GRATIS, sisanya Premium.
-- - Matematika: latihan "Pecahan Senilai — Mudah", tryout ANCHOR.
-- - Bahasa Indonesia: latihan B01 "Sampah Plastik di Laut"
--   level Mudah, tryout ANCHOR.
-- Sumber kebenaran frontend: src/data/tka/akses.ts.
--
-- Penegakan:
-- 1) Flag exam_packages.premium diselaraskan (tryout ditegakkan
--    mesin attempt yang sudah ada lewat flag ini).
-- 2) RPC get_tka_latihan_set menolak set Premium untuk siswa
--    tanpa Premium aktif (admin dikecualikan; judul set gratis
--    dan flag premium=false selalu dilayani). RPC tetap hanya
--    melayani set Latihan TKA aktif+terbit; tryout tidak dilayani.
-- ============================================================

BEGIN;

-- 1) Flag Premium: yang gratis false, sisanya true.
--    Hanya paket TKA aktif kelas 6 (latihan + tryout); paket
--    induk lama nonaktif dan konten non-TKA tidak disentuh.
UPDATE public.exam_packages
   SET premium = false
 WHERE category IN ('TKA Matematika', 'TKA Bahasa Indonesia')
   AND grade = 6
   AND is_active IS TRUE
   AND (
     (type = 'Latihan' AND title IN (
       'Latihan TKA: Pecahan Senilai — Mudah',
       'Latihan TKA P1: Pecahan Senilai — Mudah',
       'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut'
     ))
     OR (type = 'Tryout' AND title IN (
       'Tryout TKA — ANCHOR',
       'Tryout TKA P1 — ANCHOR',
       'Tryout TKA BI — ANCHOR'
     ))
   );

UPDATE public.exam_packages
   SET premium = true
 WHERE category IN ('TKA Matematika', 'TKA Bahasa Indonesia')
   AND grade = 6
   AND is_active IS TRUE
   AND type IN ('Latihan', 'Tryout')
   AND title NOT IN (
     'Latihan TKA: Pecahan Senilai — Mudah',
     'Latihan TKA P1: Pecahan Senilai — Mudah',
     'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut',
     'Tryout TKA — ANCHOR',
     'Tryout TKA P1 — ANCHOR',
     'Tryout TKA BI — ANCHOR'
   );

COMMIT;

-- 2) RPC latihan dengan gerbang Premium.
CREATE OR REPLACE FUNCTION public.get_tka_latihan_set(p_title text)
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
    AND p.category IN ('TKA Matematika', 'TKA Bahasa Indonesia')
    AND p.grade = 6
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

  -- Gerbang Premium: set gratis (judul di bawah / flag false)
  -- untuk semua siswa login; set Premium hanya admin atau
  -- siswa Premium aktif (pola enforce_consistent_premium_access).
  IF v_premium IS TRUE
     AND p_title NOT IN (
       'Latihan TKA: Pecahan Senilai — Mudah',
       'Latihan TKA P1: Pecahan Senilai — Mudah',
       'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut'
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
    pg_catalog.jsonb_agg(item ORDER BY q.id),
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
      ) AS item
    FROM public.questions q
    WHERE q.exam_package_id = v_pkg_id
  ) q;

  RETURN jsonb_build_object(
    'package_id', v_pkg_id,
    'title', p_title,
    'questions', v_rows
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_tka_latihan_set(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tka_latihan_set(text) TO authenticated;
