BEGIN;

-- Exact duplicate non-unique indexes. Their matching unique indexes
-- already provide the same leading-key access path and enforce integrity.
DROP INDEX IF EXISTS public.idx_lesson_answers_attempt_question;
DROP INDEX IF EXISTS public.idx_lesson_attempts_user_assessment;

COMMIT;
