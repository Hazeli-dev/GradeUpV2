-- TKA tahap 3 (2026-12-11): tryout TKA bisa dibuka siswa
-- lintas kelas.
--
-- Akar masalah live: 16 tryout TKA sudah terbit (aktif,
-- Published, grade 6, 30 soal, 75 menit), tetapi siswa yang
-- profilnya bukan kelas 6 menerima 0 baris dari exam_packages
-- sehingga portal menampilkan "Segera hadir" / "belum
-- diterbitkan". Dua gerbang kelas yang menutupnya:
--   1. RLS "Students read own grade published exam packages"
--      mensyaratkan profile.grade = exam_packages.grade.
--   2. start_exam_secure menolak grade profil != grade paket.
-- Portal Persiapan TKA dibuka untuk semua siswa login (latihan
-- lewat get_tka_latihan_set memang tidak bergate kelas), jadi
-- kategori TKA dikecualikan dari gerbang kelas di kedua tempat.
-- Gerbang Premium TIDAK diubah: ANCHOR gratis, tryout lain
-- tetap hanya Premium aktif. Paket non-TKA tetap sekelas.
-- Metadata paket terbit memang sudah bisa dibaca anon; soal
-- tetap hanya lewat RPC attempt/latihan.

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
          OR exam_packages.category IN (
            'TKA Matematika',
            'TKA Bahasa Indonesia'
          )
        )
    )
  )
);

-- Patch start_exam_secure: sisipkan pengecualian kategori TKA
-- pada pemeriksaan kelas. Terjaga (fail closed) bila fragmen
-- yang diharapkan tidak ditemukan; idempoten bila sudah ada.
DO $migration$
DECLARE
  v_definition text;
  v_eol text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.start_exam_secure(uuid)'::regprocedure
  )
  INTO v_definition;

  IF position('v_exam.category NOT IN' IN v_definition) > 0 THEN
    RAISE NOTICE 'start_exam_secure sudah punya pengecualian TKA, dilewati.';
    RETURN;
  END IF;

  FOREACH v_eol IN ARRAY ARRAY[chr(13) || chr(10), chr(10)]
  LOOP
    v_old :=
      '  IF NOT public.is_gradeup_admin()' || v_eol ||
      '     AND v_profile.grade IS DISTINCT FROM v_exam.grade THEN' || v_eol;
    IF position(v_old IN v_definition) > 0 THEN
      v_new :=
        '  IF NOT public.is_gradeup_admin()' || v_eol ||
        '     AND v_exam.category NOT IN (''TKA Matematika'', ''TKA Bahasa Indonesia'')' || v_eol ||
        '     AND v_profile.grade IS DISTINCT FROM v_exam.grade THEN' || v_eol;
      v_definition := replace(v_definition, v_old, v_new);
      EXECUTE v_definition;
      RETURN;
    END IF;
  END LOOP;

  RAISE EXCEPTION
    'Migrasi dibatalkan: fragmen pemeriksaan kelas start_exam_secure tidak cocok dengan versi yang diharapkan.';
END
$migration$;
