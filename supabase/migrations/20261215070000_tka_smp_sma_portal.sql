-- ============================================================
-- Migrasi: perluasan portal TKA ke SMP (kelas 9) dan SMA
-- (kelas 12) — satu menu, pemilih jenjang di dalam portal.
-- Kisi resmi: Perkaban 047/H/AN/2025 (SMP: Matematika +
-- Bahasa Indonesia) dan 045/H/AN/2025 (SMA wajib: Matematika,
-- Bahasa Indonesia, Bahasa Inggris).
--
-- Kontrak data baru (frontend: src/data/tka/topics.ts,
-- latihan-db.ts, akses.ts; dokumen: docs/tka-smp-sma.md):
-- - Kategori sama untuk semua jenjang: 'TKA Matematika' dan
--   'TKA Bahasa Indonesia' (grade 6/9/12 membedakan jenjang),
--   ditambah 'TKA Bahasa Inggris' (grade 12). Semua berawalan
--   'TKA '. (Direkonsiliasi 15 Des 2026 dengan konten yang
--   terbit; kategori berawalan jenjang tidak dipakai.)
-- - Judul latihan SMP: 'Latihan TKA SMP {Matematika|BI} {Kode}
--   {Level}: {Judul Topik}'; SMA: 'Latihan TKA SMA {Mapel}
--   {Kode} {Judul Topik} — {Level}'. Tryout SMP Matematika/
--   SMA: 'Tryout TKA {SMP|SMA} {Mapel} — {NAMA}'; SMP Bahasa
--   Indonesia: 'Tryout TKA SMP BI — {NAMA}'. Judul wajib unik
--   antarjenjang.
-- - Akses gratis per mapel-jenjang: 1 set latihan (topik
--   pertama, level Mudah) + tryout ANCHOR; sisanya Premium.
--
-- Aman diterapkan SEBELUM frontend baru ter-deploy: RPC lama
-- satu argumen dipertahankan sebagai pembungkus grade 6,
-- kategori SMP/SMA belum ada datanya, dan flag Premium SD
-- tidak berubah nilainya. Idempoten: aman dijalankan ulang.
-- ============================================================

BEGIN;

-- 1) Indeks unik judul untuk semua paket TKA. Judul latihan/
--    tryout adalah kunci lookup RPC, jadi duplikat antarjenjang
--    (mis. dua 'ANCHOR' tanpa penanda jenjang) harus mustahil.
CREATE UNIQUE INDEX IF NOT EXISTS exam_packages_tka_title_unique
  ON public.exam_packages (title)
  WHERE category LIKE 'TKA %';

-- 2) Flag Premium: yang gratis false, sisanya true, untuk
--    semua jenjang. Hanya paket TKA aktif Latihan/Tryout.
UPDATE public.exam_packages
   SET premium = title NOT IN (
     -- Latihan gratis (topik pertama, level Mudah)
     'Latihan TKA: Pecahan Senilai — Mudah',
     'Latihan TKA P1: Pecahan Senilai — Mudah',
     'Latihan TKA BI B01 Mudah: Sampah Plastik di Laut',
     'Latihan TKA SMP Matematika T01 Mudah: Bilangan Real dan Perbandingan',
     'Latihan TKA SMP BI B01 Mudah: Mangrove, Benteng Alami Pesisir',
     'Latihan TKA SMA Matematika M01 Bilangan Real dan Operasinya — Mudah',
     'Latihan TKA SMA Bahasa Indonesia B01 Mangrove, Benteng Pesisir Nusantara — Mudah',
     'Latihan TKA SMA Bahasa Inggris E01 The Old Library on the Hill — Mudah',
     -- Tryout gratis ANCHOR per mapel-jenjang
     'Tryout TKA — ANCHOR',
     'Tryout TKA P1 — ANCHOR',
     'Tryout TKA BI — ANCHOR',
     'Tryout TKA SMP Matematika — ANCHOR',
     'Tryout TKA SMP BI — ANCHOR',
     'Tryout TKA SMA Matematika — ANCHOR',
     'Tryout TKA SMA Bahasa Indonesia — ANCHOR',
     'Tryout TKA SMA Bahasa Inggris — ANCHOR'
   )
 WHERE category LIKE 'TKA %'
   AND is_active IS TRUE
   AND type IN ('Latihan', 'Tryout');

COMMIT;

-- 3) RPC latihan berjenjang: judul + grade. Kategori pola
--    'TKA %' dan grade membedakan set antarjenjang; gerbang
--    Premium sama seperti sebelumnya (judul gratis / flag
--    premium=false untuk semua siswa login).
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

REVOKE ALL ON FUNCTION public.get_tka_latihan_set(text, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tka_latihan_set(text, integer)
  TO authenticated;

-- RPC lama satu argumen dipertahankan untuk frontend SD yang
-- masih live selama transisi deploy (grade 6).
CREATE OR REPLACE FUNCTION public.get_tka_latihan_set(p_title text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.get_tka_latihan_set(p_title, 6);
$function$;

REVOKE ALL ON FUNCTION public.get_tka_latihan_set(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tka_latihan_set(text) TO authenticated;

-- 4) RLS exam_packages: semua kategori TKA dikecualikan dari
--    gerbang kelas profil (portal dibuka semua siswa login,
--    jenjang dipilih di dalam portal).
DROP POLICY IF EXISTS "Students read own grade published exam packages"
  ON public.exam_packages;

CREATE POLICY "Students read own grade published exam packages"
ON public.exam_packages
FOR SELECT
TO authenticated
USING (
  public.is_gradeup_admin()
  OR (
    is_active IS TRUE
    AND is_published IS TRUE
    AND status = 'Published'
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.role = 'student'
        AND (
          profile.grade = exam_packages.grade
          OR exam_packages.category LIKE 'TKA %'
        )
    )
  )
);

-- 5) start_exam_secure: pengecualian kelas pola 'TKA %' +
--    tryout ANCHOR selalu gratis walau flag premium keliru.
--    Terjaga (fail closed) bila fragmen tidak cocok; idempoten.
DO $migration$
DECLARE
  v_definition text;
  v_eol text;
  v_old text;
  v_new text;
  v_ubah boolean;
BEGIN
  SELECT pg_get_functiondef(
    'public.start_exam_secure(uuid)'::regprocedure
  )
  INTO v_definition;

  IF position('v_exam.category NOT LIKE ''TKA %''' IN v_definition) > 0
     AND position('v_exam.title LIKE ''%— ANCHOR''' IN v_definition) > 0 THEN
    RAISE NOTICE 'start_exam_secure sudah pola TKA %%, dilewati.';
    RETURN;
  END IF;

  FOREACH v_eol IN ARRAY ARRAY[chr(13) || chr(10), chr(10)]
  LOOP
    v_ubah := false;

    v_old :=
      '     AND v_exam.category NOT IN (''TKA Matematika'', ''TKA Bahasa Indonesia'')' || v_eol;
    IF position(v_old IN v_definition) > 0 THEN
      v_new := '     AND v_exam.category NOT LIKE ''TKA %''' || v_eol;
      v_definition := replace(v_definition, v_old, v_new);
      v_ubah := true;
    END IF;

    v_old := '  IF v_exam.premium IS TRUE' || v_eol;
    IF position('v_exam.title LIKE ''%— ANCHOR''' IN v_definition) = 0
       AND position(v_old IN v_definition) > 0 THEN
      v_new :=
        '  IF v_exam.premium IS TRUE' || v_eol ||
        '     AND NOT (v_exam.category LIKE ''TKA %''' || v_eol ||
        '              AND v_exam.type = ''Tryout''' || v_eol ||
        '              AND v_exam.title LIKE ''%— ANCHOR'')' || v_eol;
      v_definition := replace(v_definition, v_old, v_new);
      v_ubah := true;
    END IF;

    IF v_ubah THEN
      EXECUTE v_definition;
      RETURN;
    END IF;
  END LOOP;

  RAISE EXCEPTION
    'Migrasi dibatalkan: fragmen start_exam_secure tidak cocok dengan versi yang diharapkan.';
END
$migration$;
