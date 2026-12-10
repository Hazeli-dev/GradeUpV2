-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/peta-penguasaan/peta-penguasaan.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- Peta Penguasaan per Topik (GradeUp, 9 Des 2026)
-- RPC baca-saja milik siswa sendiri.
--
-- Taksonomi nyata (terverifikasi query 9 Des 2026):
-- tidak ada kolom topik/bab pada questions/exam_packages.
-- Judul paket ujian ADALAH nama topiknya (mis. "Bilangan
-- Cacah sampai 10.000", "Penjumlahan dan Pengurangan"),
-- dilengkapi subject + grade + level. Kategori soal hanya
-- mapel+jenjang (mis. "Matematika SD/MI"), bukan topik.
-- Jadi peta mengelompokkan per paket ujian (topik).
--
-- Definisi hitungan:
-- - maks 50 ujian selesai terakhir yang detail jawabannya
--   masih tersimpan (sesuai retensi) dan punya exam_id.
--   Attempt lama tanpa exam_id tidak bisa dipetakan ke
--   topik secara jujur -> dihitung terpisah sebagai
--   unmapped_attempts, tidak dikarang topiknya.
-- - per soal, jawaban attempt TERBARU yang menentukan
--   (sama seperti ulangi soal salah), jadi mengulang
--   ujian memperbaiki peta.
-- - hanya soal yang DIJAWAB yang dihitung; kosong bukan
--   salah. Topik tanpa jawaban tidak ditampilkan.
-- - status: dijawab < 5 = "Baru Mulai" (data belum cukup,
--   persen tidak diklaim kuat/lemah); selain itu
--   <60% Perlu Latihan, 60-79% Berkembang, >=80% Kuat.
-- - rekomendasi latihan: paket terbit mapel sama untuk
--   KELAS siswa sendiri (bila kelas terisi), diutamakan
--   yang belum pernah dikerjakan; bila kelas belum
--   terisi, paket topik itu sendiri bila masih terbit.
-- Tanpa tabel baru, tanpa XP.
-- =====================================================

create or replace function public.get_my_topic_mastery()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_grade integer;
  v_has_attempts boolean;
  v_unmapped integer;
  v_topics jsonb;
  v_total_answered integer;
  v_total_correct integer;
begin
  if v_user_id is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select p.grade into v_grade
  from public.profiles p
  where p.id = v_user_id;

  select exists (
    select 1 from public.exam_attempts
    where user_id = v_user_id and status = 'completed'
  ) into v_has_attempts;

  select count(*) into v_unmapped
  from public.exam_attempts
  where user_id = v_user_id and status = 'completed'
    and exam_id is null;

  with recent_attempts as (
    select a.id, a.exam_id, a.answers, a.question_snapshot,
           a.question_ids, a.created_at
    from public.exam_attempts a
    where a.user_id = v_user_id
      and a.status = 'completed'
      and a.answers is not null
      and a.exam_id is not null
    order by a.created_at desc
    limit 50
  ),
  snapshot_items as (
    select
      ra.exam_id,
      ra.created_at,
      (item->>'id')::uuid as question_id,
      item->>'correct_answer' as correct_answer,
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
      ra.exam_id,
      ra.created_at,
      q.id as question_id,
      q.correct_answer,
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
    select distinct on (exam_id, question_id) *
    from all_items
    where question_id is not null
      and correct_answer is not null
    order by exam_id, question_id, created_at desc
  ),
  per_topic as (
    select
      l.exam_id,
      count(l.user_answer) as answered,
      count(*) filter (where l.user_answer = l.correct_answer) as correct,
      max(l.created_at) as last_answered_at
    from latest_per_question l
    group by l.exam_id
    having count(l.user_answer) > 0
  ),
  enriched as (
    select
      t.exam_id,
      ep.title as topic,
      ep.subject,
      ep.grade as topic_grade,
      ep.level as topic_level,
      t.answered,
      t.correct,
      round(100.0 * t.correct / t.answered)::integer as percent,
      t.last_answered_at,
      rec.id as recommended_exam_id,
      rec.title as recommended_exam_title,
      rec.grade as recommended_exam_grade
    from per_topic t
    join public.exam_packages ep on ep.id = t.exam_id
    left join lateral (
      select r.id, r.title, r.grade
      from public.exam_packages r
      where r.status = 'Published'
        and r.is_published
        and r.is_active
        and (r.start_time is null or r.start_time <= now())
        and (
          (v_grade is not null
            and r.subject = ep.subject
            and r.grade = v_grade)
          or (v_grade is null and r.id = ep.id)
        )
      order by
        exists (
          select 1 from public.exam_attempts ea
          where ea.user_id = v_user_id
            and ea.exam_id = r.id
            and ea.status = 'completed'
        ) asc,
        r.title asc
      limit 1
    ) rec on true
  )
  select
    coalesce((
      select jsonb_agg(item order by sort_percent asc, sort_answered desc)
      from (
        select jsonb_build_object(
          'exam_id', e.exam_id,
          'topic', e.topic,
          'subject', e.subject,
          'topic_grade', e.topic_grade,
          'topic_level', e.topic_level,
          'answered', e.answered,
          'correct', e.correct,
          'percent', e.percent,
          'status', case
            when e.answered < 5 then 'baru_mulai'
            when e.percent < 60 then 'perlu_latihan'
            when e.percent < 80 then 'berkembang'
            else 'kuat'
          end,
          'last_answered_at', e.last_answered_at,
          'recommended_exam_id', e.recommended_exam_id,
          'recommended_exam_title', e.recommended_exam_title,
          'recommended_exam_grade', e.recommended_exam_grade
        ) as item,
        e.percent as sort_percent,
        e.answered as sort_answered
        from enriched e
        order by e.percent asc, e.answered desc
        limit 30
      ) picked
    ), '[]'::jsonb),
    coalesce((select sum(answered) from per_topic), 0),
    coalesce((select sum(correct) from per_topic), 0)
  into v_topics, v_total_answered, v_total_correct;

  return jsonb_build_object(
    'has_attempts', v_has_attempts,
    'unmapped_attempts', coalesce(v_unmapped, 0),
    'total_answered', coalesce(v_total_answered, 0),
    'total_correct', coalesce(v_total_correct, 0),
    'topics', coalesce(v_topics, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_topic_mastery()
  from public, anon;
grant execute on function public.get_my_topic_mastery()
  to authenticated;
