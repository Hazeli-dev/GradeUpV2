-- Revoke legacy CBT RPCs that bypass the timed, server-managed attempt lifecycle.
-- Keep the functions for rollback/administrative compatibility; only remove client execution.
REVOKE EXECUTE ON FUNCTION public.submit_exam_secure(uuid, jsonb)
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.get_exam_questions(uuid)
  FROM PUBLIC, anon, authenticated;
