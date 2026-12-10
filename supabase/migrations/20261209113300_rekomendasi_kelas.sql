-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/rekomendasi-kelas/rekomendasi-kelas.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Rekomendasi materi sesuai kelas di Overview siswa.
-- Pemetaan sama dengan filter Materi Belajar: kursus memakai
-- grade awal fase (SD 1/3/5, SMP 7, SMA/SMK 10/11) dan cocok
-- bila fase kursus memuat kelas siswa. Paket ujian memakai
-- kelas persis. Hanya Published; kursus wajib punya pelajaran
-- terbit. Urutan: belum selesai dulu, lalu yang sedang
-- dikerjakan, lalu terbaru. Tanpa popularitas karangan.

create or replace function public.get_my_class_recommendations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_level text;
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
    when v_level = 'SD' and v_grade in (1, 2) then array[1]
    when v_level = 'SD' and v_grade in (3, 4) then array[3]
    when v_level = 'SD' and v_grade in (5, 6) then array[5]
    when v_level = 'SMP' and v_grade in (7, 8, 9) then array[7]
    when v_level in ('SMA', 'SMK') and v_grade = 10 then array[10]
    when v_level in ('SMA', 'SMK') and v_grade in (11, 12) then array[11]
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
      and c.level = v_level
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
        and ep.level = v_level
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
$$;

revoke all on function public.get_my_class_recommendations()
  from public, anon;
grant execute on function public.get_my_class_recommendations()
  to authenticated;
