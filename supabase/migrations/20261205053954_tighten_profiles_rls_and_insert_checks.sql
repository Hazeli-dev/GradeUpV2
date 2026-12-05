BEGIN;

-- Replace overlapping profile policies with one explicit policy per operation.
DROP POLICY IF EXISTS "Admins manage profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;

CREATE POLICY "Profiles read own or admin"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  (SELECT auth.uid()) = id
  OR public.is_gradeup_admin()
);

CREATE POLICY "Profiles insert safe own profile or admin"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_gradeup_admin()
  OR (
    id = (SELECT auth.uid())
    AND role = 'student'
    AND plan = 'Free'
    AND is_premium IS FALSE
    AND premium_until IS NULL
    AND COALESCE(total_xp, 0) = 0
    AND COALESCE(all_time_xp, 0) = 0
    AND COALESCE(total_exams_passed, 0) = 0
    AND COALESCE(total_articles_read, 0) = 0
    AND COALESCE(level, 1) = 1
  )
);

CREATE POLICY "Profiles update own or admin"
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  (SELECT auth.uid()) = id
  OR public.is_gradeup_admin()
)
WITH CHECK (
  (SELECT auth.uid()) = id
  OR public.is_gradeup_admin()
);

COMMIT;
