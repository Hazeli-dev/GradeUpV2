-- ============================================================
-- Migrasi: RPC get_tka_latihan_set — satu set latihan TKA
-- dari database (tahap 2 frontend, 2026-12-11).
--
-- Latar: halaman latihan portal TKA mengambil 15 soal per set
-- (5 PG + 5 Benar/Salah + 5 Jawaban Ganda) dari tabel
-- `questions`. RLS `questions` hanya mengizinkan admin membaca
-- langsung, jadi siswa membaca soal latihan lewat RPC
-- SECURITY DEFINER ini — pola yang sama dengan
-- `get_tka_practice_questions` (migrasi 20261211070000,
-- PR #128). RPC itu mengambil soal acak per level dan tidak
-- bisa mengambil satu set utuh per topik/level, karena itu
-- RPC baru ini mengambil soal berdasarkan judul set.
--
-- KEAMANAN: RPC ini SENGAJA mengembalikan kunci & pembahasan
-- (latihan klien ala OneDumind: umpan balik langsung).
-- JANGAN dipakai untuk ujian resmi/tryout — ujian tetap lewat
-- start/submit_exam_secure yang tidak pernah mengirim kunci.
-- RPC ini hanya melayani set Latihan TKA yang aktif dan
-- sudah terbit (is_active, is_published, status Published,
-- kategori TKA, grade 6). Tryout dan ujian biasa TIDAK
-- dilayani: judul di luar pola 'Latihan TKA%' atau type
-- selain 'Latihan' mengembalikan daftar soal kosong.
--
-- Bentuk soal yang dikembalikan SAMA dengan RPC lama
-- (id, category, grade, question_text, options, image_url,
-- question_type, level, indicator, statements,
-- correct_answers, correct_answer, explanation) supaya
-- `fromDbQuestion` di src/data/tka/topics.ts bisa dipakai
-- langsung. Catatan: soal revisi komposisi (SQL 07/02)
-- tersimpan sebagai PG datar — kolom question_type/level/
-- statements/correct_answers di database masih kosong —
-- jadi frontend menurunkan jenis soal dari isi baris
-- (kunci multi-huruf = Jawaban Ganda; opsi kombinasi
-- Benar/Salah = Benar/Salah; sisanya Pilihan Ganda).
-- Lihat `turunkanJenisSoalLatihan` di topics.ts.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_tka_latihan_set(p_title text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_pkg_id uuid;
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT p.id INTO v_pkg_id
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
