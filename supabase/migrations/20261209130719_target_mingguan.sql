-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/target-mingguan/target-mingguan.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Target belajar mingguan GradeUp
-- Simpan hanya pilihan target siswa di profiles.weekly_target;
-- progres dihitung dari learning_activities + exam_attempts nyata.
-- Minggu Senin-Minggu Asia/Jakarta. Tanpa XP baru.

alter table public.profiles
  add column if not exists weekly_target integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_weekly_target_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_weekly_target_check
      check (weekly_target is null or (weekly_target >= 1 and weekly_target <= 50));
  end if;
end $$;

grant update (weekly_target) on public.profiles to authenticated;

create or replace function public.get_my_weekly_target()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_target integer;
  v_monday date := (date_trunc('week', (now() at time zone 'Asia/Jakarta')))::date;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_lessons integer := 0;
  v_exams integer := 0;
  v_last_lessons integer := 0;
  v_last_exams integer := 0;
begin
  if v_user_id is null then
    raise exception 'Tidak terautentikasi';
  end if;

  select p.weekly_target into v_target
  from public.profiles p
  where p.id = v_user_id;

  select
    count(*) filter (
      where (coalesce(la.ended_at, la.created_at) at time zone 'Asia/Jakarta')::date >= v_monday
    ),
    count(*) filter (
      where (coalesce(la.ended_at, la.created_at) at time zone 'Asia/Jakarta')::date >= v_monday - 7
        and (coalesce(la.ended_at, la.created_at) at time zone 'Asia/Jakarta')::date < v_monday
    )
  into v_lessons, v_last_lessons
  from public.learning_activities la
  where la.user_id = v_user_id
    and la.status = 'completed'
    and (coalesce(la.ended_at, la.created_at) at time zone 'Asia/Jakarta')::date >= v_monday - 7;

  select
    count(*) filter (
      where (ea.created_at at time zone 'Asia/Jakarta')::date >= v_monday
    ),
    count(*) filter (
      where (ea.created_at at time zone 'Asia/Jakarta')::date >= v_monday - 7
        and (ea.created_at at time zone 'Asia/Jakarta')::date < v_monday
    )
  into v_exams, v_last_exams
  from public.exam_attempts ea
  where ea.user_id = v_user_id
    and ea.status = 'completed'
    and (ea.created_at at time zone 'Asia/Jakarta')::date >= v_monday - 7;

  return jsonb_build_object(
    'target', v_target,
    'week_start', v_monday,
    'week_end', v_monday + 6,
    'days_left', greatest(0, (v_monday + 6) - v_today),
    'lessons_this_week', coalesce(v_lessons, 0),
    'exams_this_week', coalesce(v_exams, 0),
    'total_this_week', coalesce(v_lessons, 0) + coalesce(v_exams, 0),
    'total_last_week', coalesce(v_last_lessons, 0) + coalesce(v_last_exams, 0)
  );
end;
$$;

revoke all on function public.get_my_weekly_target() from public, anon;
grant execute on function public.get_my_weekly_target() to authenticated;
