-- Perbaikan pencarian katalog publik (2026-12-14)
-- Gejala: pencarian "Agama Islam" di /exams menampilkan tidak ditemukan
-- padahal 48 paket PAI terbit (judul memakai singkatan "PAI", kategori
-- "Pendidikan Agama Islam ..." dan subject "Pendidikan Agama Islam").
-- Penyebab sebenarnya bukan pencocokan judul/kategori: RPC ini sudah
-- mencocokkan judul + subject + category + description. Penyebabnya
-- v_scoped bernilai NULL saat p_student_level/p_student_grade kosong
-- (pencarian publik tanpa login), sehingga syarat "(not v_scoped or ...)"
-- bernilai NULL dan menyaring semua hasil, untuk kata kunci apa pun.
-- Perbaikan: coalesce(..., false). Ringan, tanpa indeks/tabel baru.
-- Terapkan SQL ini ke production sebelum/seiring merge PR.

CREATE OR REPLACE FUNCTION public.search_catalog(p_query text, p_kind text DEFAULT 'all'::text, p_level text DEFAULT NULL::text, p_category text DEFAULT NULL::text, p_difficulty text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_student_level text DEFAULT NULL::text, p_student_grade integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_like text;
  v_prefix text;
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_courses jsonb := '[]'::jsonb;
  v_exams jsonb := '[]'::jsonb;
  v_course_total integer := 0;
  v_exam_total integer := 0;
  v_course_total_other integer := 0;
  v_exam_total_other integer := 0;
  -- Lingkup kelas siswa hanya aktif bila jenjang+kelas valid; selain itu
  -- diabaikan (semua kelas) agar profil belum lengkap tidak dirugikan.
  -- coalesce wajib: tanpa lingkup kelas (pencarian publik) kedua
  -- perbandingan bernilai NULL, dan "not v_scoped" ikut NULL sehingga
  -- semua baris tersaring keluar (pencarian publik selalu kosong).
  v_scoped boolean := coalesce(
    p_student_level in ('SD', 'SMP', 'SMA', 'SMK')
    and p_student_grade between 1 and 12,
    false
  );
  v_course_grade integer;
begin
  if length(v_q) < 2 then
    return jsonb_build_object(
      'courses', '[]'::jsonb, 'exams', '[]'::jsonb,
      'course_total', 0, 'exam_total', 0,
      'course_total_other', 0, 'exam_total_other', 0
    );
  end if;

  -- Grade awal fase yang memuat kelas siswa (pola courses-page).
  if v_scoped then
    v_course_grade := case
      when p_student_level = 'SD' and p_student_grade in (1, 2) then 1
      when p_student_level = 'SD' and p_student_grade in (3, 4) then 3
      when p_student_level = 'SD' and p_student_grade in (5, 6) then 5
      when p_student_level = 'SMP' and p_student_grade in (7, 8, 9) then 7
      when p_student_level in ('SMA', 'SMK') and p_student_grade = 10 then 10
      when p_student_level in ('SMA', 'SMK') and p_student_grade in (11, 12) then 11
      else p_student_grade
    end;
  end if;

  -- Netralkan wildcard LIKE dari masukan pengguna.
  v_prefix := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_like := '%' || v_prefix;

  if coalesce(p_kind, 'all') in ('all', 'courses') then
    with matched as (
      select
        c.id, c.title, c.description, c.category, c.level, c.grade,
        c.instructor, c.premium, c.thumbnail,
        case
          when c.title ilike v_prefix escape '\' then 0
          when c.title ilike v_like escape '\' then 1
          when c.category ilike v_like escape '\' then 2
          else 3
        end as rank,
        count(*) over () as total
      from public.courses c
      where c.status = 'Published'
        and (c.title ilike v_like escape '\'
          or c.category ilike v_like escape '\'
          or coalesce(c.description, '') ilike v_like escape '\')
        and (p_level is null or p_level = 'all' or c.level = p_level)
        and (p_category is null or p_category = 'all' or c.category = p_category)
        and (not v_scoped
          or (c.level = p_student_level and c.grade = v_course_grade))
      order by rank, c.grade nulls last, c.title
      limit v_limit
    )
    select
      coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'description', coalesce(m.description, ''),
        'category', coalesce(m.category, 'Umum'),
        'level', coalesce(m.level, 'Umum'),
        'grade', m.grade,
        'instructor', coalesce(m.instructor, 'GradeUp'),
        'premium', coalesce(m.premium, false),
        'thumbnail', m.thumbnail,
        'lesson_count', (
          select count(l.id)::integer
          from public.course_modules mod
          join public.course_lessons l on l.module_id = mod.id
          where mod.course_id = m.id
            and mod.is_published is true
            and l.is_published is true
        )
      ) order by m.rank, m.grade nulls last, m.title), '[]'::jsonb),
      coalesce(max(m.total), 0)::integer
    into v_courses, v_course_total
    from matched m;
  end if;

  if coalesce(p_kind, 'all') in ('all', 'exams') then
    with matched as (
      select
        e.id, e.title, e.description, e.category, e.subject, e.level,
        e.grade, e.difficulty, e.duration_minutes, e.total_questions,
        e.question_count, e.premium,
        case
          when e.title ilike v_prefix escape '\' then 0
          when e.title ilike v_like escape '\' then 1
          when coalesce(e.subject, '') ilike v_like escape '\'
            or coalesce(e.category, '') ilike v_like escape '\' then 2
          else 3
        end as rank,
        count(*) over () as total
      from public.exam_packages e
      where e.status = 'Published'
        and e.is_active is true
        and e.is_published is true
        and (e.title ilike v_like escape '\'
          or coalesce(e.subject, '') ilike v_like escape '\'
          or coalesce(e.category, '') ilike v_like escape '\'
          or coalesce(e.description, '') ilike v_like escape '\')
        and (p_level is null or p_level = 'all' or e.level = p_level)
        and (p_difficulty is null or p_difficulty = 'all' or e.difficulty = p_difficulty)
        and (not v_scoped
          or (e.level = p_student_level and e.grade = p_student_grade))
      order by rank, e.grade nulls last, e.title
      limit v_limit
    )
    select
      coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'description', coalesce(m.description, ''),
        'category', coalesce(m.category, 'Umum'),
        'subject', m.subject,
        'level', coalesce(m.level, 'Umum'),
        'grade', m.grade,
        'difficulty', coalesce(m.difficulty, 'Sedang'),
        'duration_minutes', coalesce(m.duration_minutes, 0),
        'question_count', coalesce(m.total_questions, m.question_count, 0),
        'premium', coalesce(m.premium, false)
      ) order by m.rank, m.grade nulls last, m.title), '[]'::jsonb),
      coalesce(max(m.total), 0)::integer
    into v_exams, v_exam_total
    from matched m;
  end if;

  -- Hasil cocok di luar lingkup kelas siswa (hanya hitungan, tanpa
  -- judul/tautan) untuk pesan kosong yang jujur.
  if v_scoped then
    if coalesce(p_kind, 'all') in ('all', 'courses') then
      select count(*)::integer into v_course_total_other
      from public.courses c
      where c.status = 'Published'
        and (c.title ilike v_like escape '\'
          or c.category ilike v_like escape '\'
          or coalesce(c.description, '') ilike v_like escape '\')
        and (p_level is null or p_level = 'all' or c.level = p_level)
        and (p_category is null or p_category = 'all' or c.category = p_category)
        and not coalesce(c.level = p_student_level and c.grade = v_course_grade, false);
    end if;

    if coalesce(p_kind, 'all') in ('all', 'exams') then
      select count(*)::integer into v_exam_total_other
      from public.exam_packages e
      where e.status = 'Published'
        and e.is_active is true
        and e.is_published is true
        and (e.title ilike v_like escape '\'
          or coalesce(e.subject, '') ilike v_like escape '\'
          or coalesce(e.category, '') ilike v_like escape '\'
          or coalesce(e.description, '') ilike v_like escape '\')
        and (p_level is null or p_level = 'all' or e.level = p_level)
        and (p_difficulty is null or p_difficulty = 'all' or e.difficulty = p_difficulty)
        and not coalesce(e.level = p_student_level and e.grade = p_student_grade, false);
    end if;
  end if;

  return jsonb_build_object(
    'courses', v_courses,
    'exams', v_exams,
    'course_total', v_course_total,
    'exam_total', v_exam_total,
    'course_total_other', v_course_total_other,
    'exam_total_other', v_exam_total_other
  );
end;
$function$;

revoke all on function public.search_catalog(text, text, text, text, text, integer, text, integer) from public;
grant execute on function public.search_catalog(text, text, text, text, text, integer, text, integer) to anon, authenticated;
