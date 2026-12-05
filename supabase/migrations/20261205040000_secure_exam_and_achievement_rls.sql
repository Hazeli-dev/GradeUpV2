-- Secure direct API access to question bank, exam catalog, and achievements.
-- Apply only after the matching frontend branch is deployed.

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

-- 2) Remove broad grants, then restore only the privileges required by RLS.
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

-- 3) Server-side badge evaluation. The caller's identity comes only from auth.uid().
-- The old client referenced student_material_reads, which does not exist in this DB.
-- Completed lesson_progress rows are used as the supported learning-progress signal.
CREATE OR REPLACE FUNCTION public.check_and_unlock_achievements()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
  v_completed_lessons integer := 0;
  v_total_exams integer := 0;
  v_has_perfect_score boolean := false;
  v_inserted integer := 0;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu.';
  END IF;

  SELECT count(*)::integer
  INTO v_completed_lessons
  FROM public.lesson_progress lp
  WHERE lp.user_id = v_user_id
    AND lp.is_completed IS TRUE;

  SELECT count(*)::integer,
         COALESCE(bool_or(ea.score = 100), false)
  INTO v_total_exams, v_has_perfect_score
  FROM public.exam_attempts ea
  WHERE ea.user_id = v_user_id;

  INSERT INTO public.student_achievements (user_id, badge_id)
  SELECT v_user_id, eligible.badge_id
  FROM (
    VALUES
      ('read_first'::varchar, v_completed_lessons >= 1),
      ('read_master_10'::varchar, v_completed_lessons >= 10),
      ('exam_first'::varchar, v_total_exams >= 1),
      ('exam_warrior_10'::varchar, v_total_exams >= 10),
      ('perfect_score'::varchar, v_has_perfect_score)
  ) AS eligible(badge_id, is_eligible)
  INNER JOIN public.badges b ON b.id = eligible.badge_id
  WHERE eligible.is_eligible IS TRUE
  ON CONFLICT (user_id, badge_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$function$;

REVOKE ALL ON FUNCTION public.check_and_unlock_achievements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_and_unlock_achievements() TO authenticated;

COMMIT;
