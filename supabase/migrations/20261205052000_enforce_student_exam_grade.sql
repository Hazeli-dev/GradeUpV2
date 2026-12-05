-- Enforce the student's profile grade at both package-read and exam-start boundaries.
-- Anonymous visitors retain published package metadata for public pages.
DROP POLICY IF EXISTS "Read published exam packages" ON public.exam_packages;

CREATE POLICY "Public read published exam packages"
ON public.exam_packages
FOR SELECT
TO anon
USING (
  is_active IS TRUE
  AND is_published IS TRUE
  AND status = 'Published'
);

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
        AND profile.grade = exam_packages.grade
    )
  )
);

-- Patch the existing secure start RPC with a guarded, exact replacement.
-- Fail closed if the expected source fragment has changed.
DO $migration$
DECLARE
  v_definition text;
  v_eol text := chr(13) || chr(10);
  v_old text :=
    '  IF v_exam.premium IS TRUE' || v_eol ||
    '     AND NOT (' || v_eol;
  v_new text :=
    '  IF NOT public.is_gradeup_admin()' || v_eol ||
    '     AND v_profile.grade IS DISTINCT FROM v_exam.grade THEN' || v_eol ||
    '    RAISE EXCEPTION ''Paket ujian ini tidak sesuai dengan kelas pada profil Anda.'';' || v_eol ||
    '  END IF;' || v_eol || v_eol ||
    '  IF v_exam.premium IS TRUE' || v_eol ||
    '     AND NOT (' || v_eol;
BEGIN
  SELECT pg_get_functiondef(
    'public.start_exam_secure(uuid)'::regprocedure
  )
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION
      'Migrasi dibatalkan: fragmen start_exam_secure tidak cocok dengan versi yang diharapkan.';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END
$migration$;
