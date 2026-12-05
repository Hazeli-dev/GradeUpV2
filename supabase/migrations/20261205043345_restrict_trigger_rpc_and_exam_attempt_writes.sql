BEGIN;

-- These routines are trigger/event-trigger helpers, not public RPC endpoints.
REVOKE ALL ON FUNCTION public.guard_course_lessons() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_course_modules() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_lesson_assessment_questions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_lesson_assessments() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_lesson_sections() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_successful_payment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_profile_total_xp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_profiles_after_exam() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

-- CBT writes must pass through the authenticated server-side RPCs.
DROP POLICY IF EXISTS "Students insert own exam attempts" ON public.exam_attempts;
DROP POLICY IF EXISTS "Students update own exam attempts" ON public.exam_attempts;
REVOKE INSERT, UPDATE ON TABLE public.exam_attempts FROM PUBLIC, anon, authenticated;

COMMIT;
