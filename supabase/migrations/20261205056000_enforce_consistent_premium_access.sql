-- Use one Premium eligibility rule everywhere:
-- plan = Premium, is_premium = true, and premium_until is in the future.
-- A NULL expiry is not treated as lifetime access.

DROP POLICY IF EXISTS "gradeup_lessons_student_read" ON public.course_lessons;
CREATE POLICY "gradeup_lessons_student_read"
ON public.course_lessons
FOR SELECT
TO public
USING (
  is_published IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.course_modules AS m
    JOIN public.courses AS c ON c.id = m.course_id
    WHERE m.id = course_lessons.module_id
      AND m.is_published IS TRUE
      AND c.status = 'Published'
      AND (
        COALESCE(c.premium, false) IS FALSE
        OR EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.role = 'admin'
              OR (
                p.plan = 'Premium'
                AND p.is_premium IS TRUE
                AND p.premium_until > pg_catalog.now()
              )
            )
        )
      )
  )
);

DROP POLICY IF EXISTS "gradeup_modules_student_read" ON public.course_modules;
CREATE POLICY "gradeup_modules_student_read"
ON public.course_modules
FOR SELECT
TO public
USING (
  is_published IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.courses AS c
    WHERE c.id = course_modules.course_id
      AND c.status = 'Published'
      AND (
        COALESCE(c.premium, false) IS FALSE
        OR EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.role = 'admin'
              OR (
                p.plan = 'Premium'
                AND p.is_premium IS TRUE
                AND p.premium_until > pg_catalog.now()
              )
            )
        )
      )
  )
);

DROP POLICY IF EXISTS "gradeup_assessments_student_read" ON public.lesson_assessments;
CREATE POLICY "gradeup_assessments_student_read"
ON public.lesson_assessments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.course_lessons AS cl
    JOIN public.course_modules AS m ON m.id = cl.module_id
    JOIN public.courses AS c ON c.id = m.course_id
    WHERE cl.id = lesson_assessments.lesson_id
      AND cl.is_published IS TRUE
      AND m.is_published IS TRUE
      AND c.status = 'Published'
      AND (
        COALESCE(c.premium, false) IS FALSE
        OR EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.role = 'admin'
              OR (
                p.plan = 'Premium'
                AND p.is_premium IS TRUE
                AND p.premium_until > pg_catalog.now()
              )
            )
        )
      )
  )
  AND (
    assessment_type = 'final'
    OR EXISTS (
      SELECT 1
      FROM public.lesson_sections AS ls
      WHERE ls.id = lesson_assessments.section_id
        AND ls.lesson_id = lesson_assessments.lesson_id
        AND ls.is_published IS TRUE
    )
  )
);

DROP POLICY IF EXISTS "gradeup_sections_student_read" ON public.lesson_sections;
CREATE POLICY "gradeup_sections_student_read"
ON public.lesson_sections
FOR SELECT
TO authenticated
USING (
  is_published IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.course_lessons AS cl
    JOIN public.course_modules AS m ON m.id = cl.module_id
    JOIN public.courses AS c ON c.id = m.course_id
    WHERE cl.id = lesson_sections.lesson_id
      AND cl.is_published IS TRUE
      AND m.is_published IS TRUE
      AND c.status = 'Published'
      AND (
        COALESCE(c.premium, false) IS FALSE
        OR EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.role = 'admin'
              OR (
                p.plan = 'Premium'
                AND p.is_premium IS TRUE
                AND p.premium_until > pg_catalog.now()
              )
            )
        )
      )
  )
);

-- Harden the matching SECURITY DEFINER RPC checks without replacing their
-- remaining logic. Fail closed if any expected source fragment has changed.
DO $premium_access$
DECLARE
  v_signature text;
  v_definition text;
  v_old text := 'p.is_premium = true';
  v_new text := 'p.plan = ''Premium'' AND p.is_premium = true';
BEGIN
  FOREACH v_signature IN ARRAY ARRAY[
    'public.get_lesson_learning_progress(uuid)',
    'public.get_lesson_assessment_progress(uuid)',
    'public.start_lesson_assessment(uuid)',
    'public.submit_lesson_assessment_answer(uuid,uuid,text)'
  ]
  LOOP
    SELECT pg_get_functiondef(v_signature::regprocedure)
    INTO v_definition;

    IF position(v_old IN v_definition) = 0 THEN
      RAISE EXCEPTION
        'Migrasi dibatalkan: pemeriksaan Premium pada % tidak cocok.',
        v_signature;
    END IF;

    v_definition := replace(v_definition, v_old, v_new);
    EXECUTE v_definition;
  END LOOP;

  SELECT pg_get_functiondef(
    'public.start_exam_secure(uuid)'::regprocedure
  )
  INTO v_definition;

  IF position('v_profile.is_premium IS TRUE' IN v_definition) = 0 THEN
    RAISE EXCEPTION
      'Migrasi dibatalkan: pemeriksaan Premium start_exam_secure tidak cocok.';
  END IF;

  v_definition := replace(
    v_definition,
    'v_profile.is_premium IS TRUE',
    'v_profile.plan = ''Premium'' AND v_profile.is_premium IS TRUE'
  );
  EXECUTE v_definition;
END
$premium_access$;