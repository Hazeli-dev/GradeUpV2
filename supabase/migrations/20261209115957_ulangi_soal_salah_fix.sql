-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/ulangi-soal-salah/ulangi-soal-salah-fix.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- Ulangi Soal yang Salah — PERBAIKAN bug 42P01 (GradeUp, 9 Des 2026)
-- Akar bug: jsonb_agg(q order by q.created_at) — q adalah nama
-- kolom hasil subquery, tetapi q.created_at ditafsirkan Postgres
-- sebagai rujukan tabel q yang tidak ada di FROM. Diperbaiki
-- menjadi alias item + order by created_at.
-- RPC baca-saja: soal yang dijawab SALAH dari detail ujian
-- tersimpan milik siswa sendiri (maks 50 ujian selesai
-- terakhir yang detailnya masih ada, sesuai retensi).
-- Deduplikasi per soal (attempt terbaru yang menentukan),
-- dibatasi per sesi. Soal tidak dijawab TIDAK dihitung salah.
-- Tidak mengubah hasil ujian asli, tidak memberi XP.
-- =====================================================

create or replace function public.get_my_wrong_questions(
  p_limit integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 20));
  v_has_attempts boolean;
  v_has_detail boolean;
  v_total_wrong integer;
  v_questions jsonb;
begin
  if v_user_id is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select exists (
    select 1 from public.exam_attempts
    where user_id = v_user_id and status = 'completed'
  ) into v_has_attempts;

  select exists (
    select 1 from public.exam_attempts
    where user_id = v_user_id and status = 'completed'
      and answers is not null
  ) into v_has_detail;

  with recent_attempts as (
    select a.id, a.exam_id, a.answers, a.question_snapshot,
           a.question_ids, a.created_at
    from public.exam_attempts a
    where a.user_id = v_user_id
      and a.status = 'completed'
      and a.answers is not null
    order by a.created_at desc
    limit 50
  ),
  snapshot_items as (
    select
      ra.created_at,
      ra.exam_id,
      (item->>'id')::uuid as question_id,
      item->>'category' as category,
      item->>'question_text' as question_text,
      item->'options' as options,
      item->>'correct_answer' as correct_answer,
      nullif(item->>'explanation', '') as explanation,
      item->>'image_url' as image_url,
      case
        when (ra.answers->>(item->>'id')) ~ '^[0-9]+$' then
          coalesce(
            (select opt->>'id'
             from jsonb_array_elements(item->'options')
               with ordinality as o(opt, ord)
             where ord = (ra.answers->>(item->>'id'))::integer + 1),
            ra.answers->>(item->>'id'))
        else ra.answers->>(item->>'id')
      end as user_answer
    from recent_attempts ra,
         jsonb_array_elements(coalesce(ra.question_snapshot, '[]'::jsonb)) item
    where jsonb_typeof(coalesce(ra.question_snapshot, '[]'::jsonb)) = 'array'
      and jsonb_array_length(coalesce(ra.question_snapshot, '[]'::jsonb)) > 0
  ),
  legacy_items as (
    select
      ra.created_at,
      ra.exam_id,
      q.id as question_id,
      q.category,
      q.question_text,
      q.options,
      q.correct_answer,
      nullif(q.explanation, '') as explanation,
      q.image_url,
      case
        when (ra.answers->>q.id::text) ~ '^[0-9]+$' then
          coalesce(
            (select opt->>'id'
             from jsonb_array_elements(q.options)
               with ordinality as o(opt, ord)
             where ord = (ra.answers->>q.id::text)::integer + 1),
            ra.answers->>q.id::text)
        else ra.answers->>q.id::text
      end as user_answer
    from recent_attempts ra
    join public.questions q
      on q.exam_package_id = ra.exam_id
     and ra.question_ids @> jsonb_build_array(q.id::text)
    where coalesce(jsonb_array_length(
            case when jsonb_typeof(ra.question_snapshot) = 'array'
                 then ra.question_snapshot else '[]'::jsonb end), 0) = 0
  ),
  all_items as (
    select * from snapshot_items
    union all
    select * from legacy_items
  ),
  latest_per_question as (
    select distinct on (question_id) *
    from all_items
    where question_id is not null
      and question_text is not null
      and options is not null
      and correct_answer is not null
    order by question_id, created_at desc
  ),
  wrong as (
    select l.*, ep.title as exam_title
    from latest_per_question l
    left join public.exam_packages ep on ep.id = l.exam_id
    where l.user_answer is not null
      and l.user_answer <> l.correct_answer
  )
  select
    (select count(*) from wrong),
    coalesce((
      select jsonb_agg(item order by created_at desc)
      from (
        select jsonb_build_object(
          'question_id', w.question_id,
          'category', w.category,
          'question_text', w.question_text,
          'options', w.options,
          'correct_answer', w.correct_answer,
          'explanation', w.explanation,
          'image_url', w.image_url,
          'exam_title', w.exam_title,
          'last_wrong_at', w.created_at
        ) as item, w.created_at
        from wrong w
        order by w.created_at desc
        limit v_limit
      ) picked
    ), '[]'::jsonb)
  into v_total_wrong, v_questions;

  return jsonb_build_object(
    'has_attempts', v_has_attempts,
    'has_detail', v_has_detail,
    'total_wrong', coalesce(v_total_wrong, 0),
    'questions', coalesce(v_questions, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_wrong_questions(integer)
  from public, anon;
grant execute on function public.get_my_wrong_questions(integer)
  to authenticated;
