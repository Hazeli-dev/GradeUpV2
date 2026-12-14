-- ============================================================
-- BELUM DITERAPKAN KE PRODUCTION — MENUNGGU PERSETUJUAN KOORDINATOR
-- Disiapkan 2026-12-15 oleh Divisi Website GradeUp dari audit
-- jadwal belajar sesudah pemindahan fase materi/paket 14-15 Des 2026.
-- JANGAN jalankan sebelum koordinator menyetujui; sesudah diterapkan,
-- ubah header ini menjadi catatan migrasi dokumentasi seperti pola repo.
--
-- Isi:
-- 1. get_daily_learning_recommendations_v2:
--    - profil MI/MTs/MA/SMK dipetakan ke level paket SD/SMP/SMA
--      (sebelumnya siswa SMK menerima 0 rekomendasi jadwal karena
--      paket berlevel SMA sedangkan profilnya SMK);
--    - definisi Premium diselaraskan dengan start_exam_secure
--      (plan='Premium' + is_premium + premium_until terisi & belum
--      lewat; sebelumnya premium_until NULL dianggap Premium aktif
--      di rekomendasi tetapi ditolak saat memulai ujian);
--    - jadwal lama berkategori cabang seni SD tersambung ke paket
--      payung Seni Budaya SD/MI.
-- 2. get_my_class_recommendations:
--    - pemetaan level yang sama;
--    - kursus sefase yang kelasnya tidak melampaui kelas siswa
--      (kursus Persiapan TKA kelas 6 kini ikut direkomendasikan
--      untuk siswa kelas 6; sebelumnya hanya grade awal fase 5).
-- Gerbang kelas paket ujian TIDAK diubah: paket non-TKA tetap
-- sekelas persis, kategori TKA tetap lintas kelas.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_daily_learning_recommendations_v2(p_day_of_week smallint)
 RETURNS TABLE(schedule_id uuid, day_of_week smallint, subject text, sort_order integer, package_id uuid, package_title text, description text, category text, grade integer, level text, duration_minutes integer, total_questions integer, passing_score integer, premium boolean, start_time timestamp with time zone, end_time timestamp with time zone, has_passed boolean, student_has_premium boolean, access_status text, can_attempt boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    SELECT
        s.id AS schedule_id,
        s.day_of_week,
        s.subject,
        s.sort_order,
        ep.id AS package_id,
        ep.title AS package_title,
        ep.description,
        ep.category,
        ep.grade,
        ep.level,
        ep.duration_minutes,
        ep.total_questions,
        ep.passing_score,
        COALESCE(ep.premium, false) AS premium,
        ep.start_time,
        ep.end_time,

        EXISTS (
            SELECT 1
            FROM public.exam_attempts ea
            WHERE ea.user_id = auth.uid()
              AND ea.exam_id = ep.id
              AND LOWER(TRIM(ea.status)) = 'completed'
              AND ea.score >= COALESCE(ep.passing_score, 75)
        ) AS has_passed,

        (
            pr.plan = 'Premium'
            AND COALESCE(pr.is_premium, false) = true
            AND pr.premium_until IS NOT NULL
            AND pr.premium_until > now()
        ) AS student_has_premium,

        CASE
            WHEN EXISTS (
                SELECT 1
                FROM public.exam_attempts ea
                WHERE ea.user_id = auth.uid()
                  AND ea.exam_id = ep.id
                  AND LOWER(TRIM(ea.status)) = 'completed'
                  AND ea.score >= COALESCE(ep.passing_score, 75)
            ) THEN 'completed'

            WHEN ep.start_time IS NOT NULL
                 AND ep.start_time > now()
                THEN 'upcoming'

            WHEN ep.end_time IS NOT NULL
                 AND ep.end_time <= now()
                THEN 'closed'

            WHEN COALESCE(ep.premium, false) = true
                 AND NOT (
                     pr.plan = 'Premium'
                     AND COALESCE(pr.is_premium, false) = true
                     AND pr.premium_until IS NOT NULL
                     AND pr.premium_until > now()
                 )
                THEN 'premium_locked'

            ELSE 'open'
        END AS access_status,

        (
            NOT EXISTS (
                SELECT 1
                FROM public.exam_attempts ea
                WHERE ea.user_id = auth.uid()
                  AND ea.exam_id = ep.id
                  AND LOWER(TRIM(ea.status)) = 'completed'
                  AND ea.score >= COALESCE(ep.passing_score, 75)
            )
            AND (
                ep.start_time IS NULL
                OR ep.start_time <= now()
            )
            AND (
                ep.end_time IS NULL
                OR ep.end_time > now()
            )
            AND (
                COALESCE(ep.premium, false) = false
                OR (
                    pr.plan = 'Premium'
                    AND COALESCE(pr.is_premium, false) = true
                    AND pr.premium_until IS NOT NULL
                    AND pr.premium_until > now()
                )
            )
        ) AS can_attempt

    FROM public.student_learning_schedules s
    JOIN public.profiles pr
        ON pr.id = auth.uid()
    JOIN public.exam_packages ep
        ON (
            LOWER(TRIM(ep.category)) = LOWER(TRIM(s.subject))
            -- Jadwal lama berkategori cabang seni SD (mis. Seni Tari
            -- SD/MI) tetap tersambung ke paket payung Seni Budaya SD/MI
            -- sesudah penataan kategori paket 14-15 Des 2026.
            OR (
                LOWER(TRIM(ep.category)) = 'seni budaya sd/mi'
                AND LOWER(TRIM(s.subject)) IN (
                    'seni tari sd/mi', 'seni rupa sd/mi',
                    'seni musik sd/mi'
                )
            )
        )
        AND ep.grade = pr.grade
        -- Profil MI/MTs/MA/SMK dipetakan ke level paket SD/SMP/SMA.
        AND CASE UPPER(TRIM(ep.level))
                WHEN 'MI' THEN 'SD' WHEN 'MTS' THEN 'SMP'
                WHEN 'MA' THEN 'SMA' WHEN 'SMK' THEN 'SMA'
                ELSE UPPER(TRIM(ep.level))
            END
          = CASE UPPER(TRIM(pr.education_level))
                WHEN 'MI' THEN 'SD' WHEN 'MTS' THEN 'SMP'
                WHEN 'MA' THEN 'SMA' WHEN 'SMK' THEN 'SMA'
                ELSE UPPER(TRIM(pr.education_level))
            END

    WHERE
        s.user_id = auth.uid()
        AND s.day_of_week = (p_day_of_week + 1)
        AND s.is_active = TRUE
        AND LOWER(TRIM(ep.type)) = 'latihan'
        AND ep.is_active = TRUE
        AND ep.is_published = TRUE
        AND LOWER(TRIM(ep.status)) = 'published'
        AND pr.role = 'student'
        AND pr.grade IS NOT NULL
        AND pr.education_level IS NOT NULL

    ORDER BY s.sort_order ASC, ep.title ASC;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_class_recommendations()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_level text;
  v_match_level text;
  v_grade integer;
  v_course_grades integer[];
  v_courses jsonb;
  v_exams jsonb;
begin
  if v_user_id is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select p.education_level, p.grade
    into v_level, v_grade
  from public.profiles p
  where p.id = v_user_id;

  -- Kursus & paket memakai level SD/SMP/SMA; profil MI/MTs/MA/SMK
  -- dipetakan ke jenjang yang sama agar rekomendasi tidak kosong.
  v_match_level := case upper(trim(coalesce(v_level, '')))
    when 'MI' then 'SD'
    when 'MTS' then 'SMP'
    when 'MA' then 'SMA'
    when 'SMK' then 'SMA'
    else upper(trim(coalesce(v_level, '')))
  end;

  if v_level is null or v_grade is null then
    return jsonb_build_object(
      'education_level', v_level,
      'grade', v_grade,
      'courses', '[]'::jsonb,
      'exams', '[]'::jsonb
    );
  end if;

  -- Grade awal fase yang memuat kelas siswa (pola courses-page).
  v_course_grades := case
    when v_match_level = 'SD' and v_grade in (1, 2) then array[1]
    when v_match_level = 'SD' and v_grade = 3 then array[3]
    when v_match_level = 'SD' and v_grade = 4 then array[3, 4]
    when v_match_level = 'SD' and v_grade = 5 then array[5]
    when v_match_level = 'SD' and v_grade = 6 then array[5, 6]
    when v_match_level = 'SMP' and v_grade = 7 then array[7]
    when v_match_level = 'SMP' and v_grade = 8 then array[7, 8]
    when v_match_level = 'SMP' and v_grade = 9 then array[7, 8, 9]
    when v_match_level = 'SMA' and v_grade = 10 then array[10]
    when v_match_level = 'SMA' and v_grade = 11 then array[11]
    when v_match_level = 'SMA' and v_grade = 12 then array[11, 12]
    else array[v_grade]
  end;

  with completed as (
    select distinct s.lesson_id
    from (
      select coalesce(
               nullif(btrim(la.metadata ->> 'lesson_id'), ''),
               case when la.activity_type = 'reading'
                    then la.reference_id::text end
             ) as lesson_id
      from public.learning_activities la
      where la.user_id = v_user_id
        and la.status = 'completed'
    ) s
    where s.lesson_id is not null
  ),
  course_stats as (
    select
      c.id,
      c.title,
      c.category,
      c.premium,
      c.created_at,
      count(l.id) filter (
        where l.is_published is true and m.is_published is true
      )::integer as lessons_total,
      count(l.id) filter (
        where l.is_published is true
          and m.is_published is true
          and comp.lesson_id is not null
      )::integer as lessons_completed
    from public.courses c
    left join public.course_modules m on m.course_id = c.id
    left join public.course_lessons l on l.module_id = m.id
    left join completed comp on comp.lesson_id = l.id::text
    where c.status = 'Published'
      and upper(trim(c.level)) = v_match_level
      and c.grade = any (v_course_grades)
    group by c.id, c.title, c.category, c.premium, c.created_at
    having count(l.id) filter (
      where l.is_published is true and m.is_published is true
    ) > 0
  )
  select coalesce(jsonb_agg(item order by ord), '[]'::jsonb)
    into v_courses
  from (
    select
      row_number() over (
        order by
          (lessons_completed >= lessons_total) asc,
          lessons_completed desc,
          created_at desc
      ) as ord,
      jsonb_build_object(
        'id', id,
        'title', title,
        'category', category,
        'premium', coalesce(premium, false),
        'lessons_total', lessons_total,
        'lessons_completed', lessons_completed
      ) as item
    from course_stats
    order by
      (lessons_completed >= lessons_total) asc,
      lessons_completed desc,
      created_at desc
    limit 4
  ) ranked;

  select coalesce(jsonb_agg(item order by ord), '[]'::jsonb)
    into v_exams
  from (
    select
      row_number() over (
        order by attempted asc, e.start_time desc nulls last, e.created_at desc
      ) as ord,
      jsonb_build_object(
        'id', e.id,
        'title', e.title,
        'category', e.category,
        'subject', e.subject,
        'premium', coalesce(e.premium, false),
        'total_questions', coalesce(e.total_questions, e.question_count),
        'duration_minutes', coalesce(e.duration_minutes, e.duration),
        'attempted', attempted
      ) as item
    from (
      select
        ep.*,
        exists (
          select 1
          from public.exam_attempts ea
          where ea.user_id = v_user_id
            and ea.exam_id = ep.id
            and ea.status = 'completed'
        ) as attempted
      from public.exam_packages ep
      where ep.status = 'Published'
        and upper(trim(ep.level)) = v_match_level
        and ep.grade = v_grade
        and (ep.start_time is null or ep.start_time <= now())
        and (ep.end_time is null or ep.end_time >= now())
    ) e
    order by attempted asc, e.start_time desc nulls last, e.created_at desc
    limit 3
  ) ranked;

  return jsonb_build_object(
    'education_level', v_level,
    'grade', v_grade,
    'courses', coalesce(v_courses, '[]'::jsonb),
    'exams', coalesce(v_exams, '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.get_my_class_recommendations()
  from public, anon;
grant execute on function public.get_my_class_recommendations()
  to authenticated;
