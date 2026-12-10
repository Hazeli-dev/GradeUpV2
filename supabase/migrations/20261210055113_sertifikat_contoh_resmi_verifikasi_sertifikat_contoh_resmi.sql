-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/sertifikat-contoh-resmi/verifikasi-sertifikat-contoh-resmi.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================================
-- Verifikasi Sertifikat Publik (tujuan QR di sertifikat)
-- + Sertifikat Contoh Resmi permanen GU-CONTOH01.
-- Disiapkan 2026-12-10 untuk ditinjau pimpinan. JANGAN dijalankan
-- tanpa peninjauan pimpinan.
--
-- GU-CONTOH01 adalah nomor contoh resmi GradeUp: QR pada gambar
-- contoh sertifikat membuka halaman verifikasi berlabel jelas
-- "Sertifikat Contoh Resmi GradeUp" (bukan siswa nyata). Nomor
-- siswa nyata GU-<8 hex> diverifikasi seperti sebelumnya; nomor
-- palsu lain tetap valid=false.
--
-- Nomor sertifikat saat ini deterministik: GU-<8 hex> dari FNV-1a
-- 32-bit atas lower(trim(nama siswa)) || '|' || course_id
-- (certificateNumber di src/services/certificate.service.ts).
-- RPC ini menghitung ulang nomor yang sama untuk semua kombinasi
-- siswa x kursus yang benar-benar selesai (definisi selesai sama
-- persis dengan get_my_certificates), lalu mengembalikan hanya
-- sah/tidak + nama + kursus + tanggal. Tanpa email/data pribadi.
--
-- Catatan: 8 hex = ruang 4 miliar; tebakan acak sangat kecil
-- kemungkinannya, tetapi untuk jangka panjang nomor yang lebih
-- panjang/acak per sertifikat lebih kuat. Skema nomor TIDAK diubah
-- di sini agar sertifikat yang sudah dicetak tetap sah.
-- Nama non-ASCII: JS memakai unit UTF-16, SQL memakai codepoint;
-- untuk nama Latin biasa hasilnya identik.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.verify_certificate(p_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_target text := upper(btrim(coalesce(p_number, '')));
  v_row record;
  v_input text;
  v_hash bigint;
  v_i integer;
  v_number text;
BEGIN
  -- Sertifikat contoh resmi permanen (QR pada gambar contoh).
  -- Jujur berlabel contoh, tidak menyamar sebagai siswa nyata.
  IF v_target = 'GU-CONTOH01' THEN
    RETURN jsonb_build_object(
      'valid', true,
      'is_sample', true,
      'sample_label', 'Sertifikat Contoh Resmi GradeUp',
      'note', 'Ini adalah contoh tampilan sertifikat resmi GradeUp, bukan sertifikat milik siswa nyata. Sertifikat siswa GradeUp yang asli terverifikasi dengan nomornya masing-masing di halaman ini.',
      'number', 'GU-CONTOH01',
      'student_name', 'Contoh Siswa GradeUp',
      'course_title', 'Matematika - Level 1',
      'category_name', 'Matematika SD/MI',
      'completed_at', '2026-12-10T00:00:00+07:00'::timestamptz
    );
  END IF;

  IF v_target !~ '^GU-[0-9A-F]{8}$' THEN
    RETURN jsonb_build_object('valid', false);
  END IF;

  FOR v_row IN
    WITH completed AS (
      SELECT s.user_id,
             s.lesson_id,
             max(s.created_at) AS last_completed_at
      FROM (
        SELECT la2.user_id,
               COALESCE(
                 NULLIF(btrim(la2.metadata ->> 'lesson_id'), ''),
                 CASE WHEN la2.activity_type = 'reading'
                      THEN la2.reference_id::text END
               ) AS lesson_id,
               la2.created_at
        FROM public.learning_activities la2
        WHERE la2.status = 'completed'
      ) s
      WHERE s.lesson_id IS NOT NULL
      GROUP BY s.user_id, s.lesson_id
    ),
    course_lessons_published AS (
      SELECT c.id AS course_id,
             c.title AS course_title,
             c.category AS category_name,
             l.id AS lesson_id
      FROM public.courses c
      JOIN public.course_modules m ON m.course_id = c.id
      JOIN public.course_lessons l ON l.module_id = m.id
      WHERE c.status = 'Published'
        AND l.is_published IS TRUE
    )
    SELECT
      COALESCE(NULLIF(btrim(p.full_name), ''),
               NULLIF(btrim(p.name), ''),
               'Siswa GradeUp') AS student_name,
      clp.course_id,
      clp.course_title,
      clp.category_name,
      max(comp.last_completed_at) AS completed_at
    FROM public.profiles p
    CROSS JOIN course_lessons_published clp
    LEFT JOIN completed comp
      ON comp.user_id = p.id
     AND comp.lesson_id = clp.lesson_id::text
    WHERE p.role = 'student'
    GROUP BY p.id, student_name, clp.course_id,
             clp.course_title, clp.category_name
    HAVING count(*) > 0
       AND count(comp.lesson_id) = count(*)
  LOOP
    v_input := lower(btrim(v_row.student_name)) || '|' ||
               v_row.course_id::text;
    v_hash := 2166136261; -- 0x811c9dc5
    FOR v_i IN 1 .. length(v_input) LOOP
      v_hash := (v_hash # ascii(substr(v_input, v_i, 1)))::bigint;
      -- kali prima FNV 16777619 modulo 2^32
      v_hash := (v_hash * 16777619) % 4294967296;
    END LOOP;
    v_number := 'GU-' || upper(lpad(to_hex(v_hash), 8, '0'));
    IF v_number = v_target THEN
      RETURN jsonb_build_object(
        'valid', true,
        'is_sample', false,
        'number', v_number,
        'student_name', v_row.student_name,
        'course_title', v_row.course_title,
        'category_name', v_row.category_name,
        'completed_at', v_row.completed_at
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object('valid', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.verify_certificate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_certificate(text)
  TO anon, authenticated;

COMMIT;
