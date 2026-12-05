DROP POLICY IF EXISTS "Read published exam packages" ON public.exam_packages;

CREATE POLICY "Read published exam packages"
ON public.exam_packages
FOR SELECT
TO anon, authenticated
USING (
  (
    is_active IS TRUE
    AND is_published IS TRUE
    AND status = 'Published'
  )
  OR (
    (SELECT auth.uid()) IS NOT NULL
    AND public.is_gradeup_admin()
  )
);
