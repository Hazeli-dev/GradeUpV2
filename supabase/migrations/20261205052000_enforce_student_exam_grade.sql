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
  v_old text := $old$
  IF v_exam.premium IS TRUE
     AND NOT (
$old$;
  v_new text := $new$
  IF NOT public.is_gradeup_admin()
     AND v_profile.grade IS DISTINCT FROM v_exam.grade THEN
    RAISE EXCEPTION 'Paket ujian ini tidak sesuai dengan kelas pada profil Anda.';
  END IF;

  IF v_exam.premium IS TRUE
     AND NOT (
$new$;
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
