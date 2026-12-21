-- Target pengumuman khusus siswa yang belum mengisi jenjang/kelas.
-- Nilai BELUM_DIISI pada target_education_level berarti pengumuman
-- hanya tampil selama profil siswa belum lengkap; begitu jenjang
-- dan kelas terisi, pengumuman berhenti tampil untuk siswa itu.
alter table public.announcements
  drop constraint if exists announcements_target_level_check;
alter table public.announcements
  add constraint announcements_target_level_check
  check (
    target_education_level is null
    or target_education_level = any (
      array['SD'::text, 'SMP'::text, 'SMA'::text, 'SMK'::text, 'BELUM_DIISI'::text]
    )
  );

create or replace function public.announcement_target_matches(
  p_target_education_level text,
  p_target_grade integer
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select
    case
      when p_target_education_level = 'BELUM_DIISI' then exists (
        select 1
        from public.profiles p
        where p.id = (select auth.uid())
          and (p.education_level is null or p.grade is null)
      )
      else
        p_target_education_level is null
        and p_target_grade is null
        or exists (
          select 1
          from public.profiles p
          where p.id = (select auth.uid())
            and (
              p_target_education_level is null
              or p.education_level = p_target_education_level
            )
            and (
              p_target_grade is null
              or p.grade = p_target_grade
            )
        )
    end;
$function$;

create or replace function public.get_admin_announcement_read_stats()
returns table(announcement_id uuid, read_count bigint, audience_count bigint)
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not coalesce(public.is_gradeup_admin(), false) then
    raise exception 'Hanya admin yang boleh melihat statistik pengumuman.';
  end if;

  return query
  select
    a.id,
    (
      select count(*)
      from public.announcement_reads r
      where r.announcement_id = a.id
    ),
    (
      select count(*)
      from public.profiles p
      where lower(coalesce(p.role, '')) = 'student'
        and (
          case
            when a.target_education_level = 'BELUM_DIISI'
              then p.education_level is null or p.grade is null
            else
              (a.target_education_level is null
                or p.education_level = a.target_education_level)
              and (a.target_grade is null or p.grade = a.target_grade)
          end
        )
    )
  from public.announcements a;
end;
$function$;
