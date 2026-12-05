BEGIN;

ALTER FUNCTION public.apply_referral_code(text) SET search_path = pg_catalog, public;
ALTER FUNCTION public.close_gradeup_chat(uuid) SET search_path = pg_catalog, public;
ALTER FUNCTION public.get_gradeup_chat_unread_count() SET search_path = pg_catalog, public;
ALTER FUNCTION public.get_lesson_assessment_progress(uuid) SET search_path = pg_catalog, public;
ALTER FUNCTION public.get_lesson_learning_progress(uuid) SET search_path = pg_catalog, public;
ALTER FUNCTION public.guard_course_lessons() SET search_path = pg_catalog, public;
ALTER FUNCTION public.guard_course_modules() SET search_path = pg_catalog, public;
ALTER FUNCTION public.guard_lesson_assessment_questions() SET search_path = pg_catalog, public;
ALTER FUNCTION public.guard_lesson_assessments() SET search_path = pg_catalog, public;
ALTER FUNCTION public.guard_lesson_sections() SET search_path = pg_catalog, public;
ALTER FUNCTION public.manage_course_lifecycle(uuid, text) SET search_path = pg_catalog, public;
ALTER FUNCTION public.mark_gradeup_chat_as_read(uuid) SET search_path = pg_catalog, public;
ALTER FUNCTION public.start_lesson_assessment(uuid) SET search_path = pg_catalog, public;
ALTER FUNCTION public.submit_lesson_assessment_answer(uuid, uuid, text) SET search_path = pg_catalog, public;

COMMIT;
