-- Secure direct API access to question bank, exam catalog, and achievements.
-- Apply only after the matching frontend branch is deployed.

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
