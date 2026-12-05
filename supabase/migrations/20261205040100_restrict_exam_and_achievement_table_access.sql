-- Restrict direct API access to exam, question, and achievement tables.
-- Apply after the frontend branch containing the matching RPC call and query filters is deployed.

BEGIN;

-- 1) Replace the permissive policies with role-scoped policies.
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.questions;
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.exam_packages;
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.exams;
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.badges;
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.student_achievements;

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_achievements ENABLE ROW LEVEL SECURITY;

-- Questions contain answer keys. Direct access is administrator-only.
CREATE POLICY "Administrators manage question bank"
ON public.questions
FOR ALL TO authenticated
USING (public.is_gradeup_admin())
WITH CHECK (public.is_gradeup_admin());

-- Students and guests may see only active, published packages.
-- Admins retain visibility of drafts and full CRUD access.
CREATE POLICY "Read published exam packages"
ON public.exam_packages
FOR SELECT TO anon, authenticated
USING (
  (
    is_active IS TRUE
    AND is_published IS TRUE
    AND status = 'Published'
  )
  OR (auth.uid() IS NOT NULL AND public.is_gradeup_admin())
);

CREATE POLICY "Administrators insert exam packages"
ON public.exam_packages
FOR INSERT TO authenticated
WITH CHECK (public.is_gradeup_admin());

CREATE POLICY "Administrators update exam packages"
ON public.exam_packages
FOR UPDATE TO authenticated
USING (public.is_gradeup_admin())
WITH CHECK (public.is_gradeup_admin());

CREATE POLICY "Administrators delete exam packages"
ON public.exam_packages
FOR DELETE TO authenticated
USING (public.is_gradeup_admin());

-- The legacy exams table has no direct frontend references in the inspected app.
-- Keep it administrator-only until a real student/public use case is established.
CREATE POLICY "Administrators manage legacy exams"
ON public.exams
FOR ALL TO authenticated
USING (public.is_gradeup_admin())
WITH CHECK (public.is_gradeup_admin());

-- Badge catalog is readable; only admins may change catalog definitions.
CREATE POLICY "Read badge catalog"
ON public.badges
FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY "Administrators insert badges"
ON public.badges
FOR INSERT TO authenticated
WITH CHECK (public.is_gradeup_admin());

CREATE POLICY "Administrators update badges"
ON public.badges
FOR UPDATE TO authenticated
USING (public.is_gradeup_admin())
WITH CHECK (public.is_gradeup_admin());

CREATE POLICY "Administrators delete badges"
ON public.badges
FOR DELETE TO authenticated
USING (public.is_gradeup_admin());

-- Students may read only their own achievements; admins may audit all.
-- No direct client INSERT/UPDATE/DELETE policy is created.
CREATE POLICY "Read own or administer student achievements"
ON public.student_achievements
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.is_gradeup_admin()
);

REVOKE ALL PRIVILEGES ON TABLE
  public.questions,
  public.exam_packages,
  public.exams,
  public.badges,
  public.student_achievements
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.questions,
  public.exam_packages,
  public.exams,
  public.badges
TO authenticated;

GRANT SELECT ON TABLE public.exam_packages, public.badges
TO anon;

GRANT SELECT ON TABLE
  public.exam_packages,
  public.badges,
  public.student_achievements
TO authenticated;



COMMIT;
