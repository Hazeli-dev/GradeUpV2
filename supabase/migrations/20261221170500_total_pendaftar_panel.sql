-- Panel Perkembangan Harian: tampilkan total semua siswa
-- terdaftar di kartu pendaftar baru (21 Des 2026).
-- User bingung: kartu menunjukkan 57 (pendaftar hari ini
-- saja) padahal total pendaftar sudah 70-an. RPC kini juga
-- mengembalikan totals.total_students (semua siswa terdaftar)
-- dan totals.registrations_this_month, dihitung dari tabel
-- profiles yang sudah ada, tanpa tabel/kolom baru.

-- Metrik perkembangan harian untuk admin: deret p_days hari
-- terakhir (tanggal Asia/Jakarta) + ringkasan hari ini,
-- kemarin, dan 7 hari terakhir.
--   online        siswa unik tercatat online hari itu
--                 (null = sebelum pencatatan dimulai)
--   registrations pendaftar siswa baru hari itu
--   learning      siswa unik yang membuka/menyelesaikan
--                 materi atau latihan, atau memulai ujian
--   exam_students siswa unik yang memulai sesi ujian
create or replace function public.get_admin_growth_stats(
  p_days integer default 14
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_days integer := least(greatest(coalesce(p_days, 14), 7), 31);
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_start date := v_today - (v_days - 1);
  v_recording_since date;
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat statistik perkembangan.';
  end if;

  select min(day) into v_recording_since
    from public.daily_online_stats;

  with days as (
    select generate_series(v_start, v_today, interval '1 day')::date as day
  ),
  reg as (
    select (p.created_at at time zone 'Asia/Jakarta')::date as day,
           count(*)::integer as n
      from public.profiles p
     where p.role = 'student'
       and (p.created_at at time zone 'Asia/Jakarta')::date
           between v_start and v_today
     group by 1
  ),
  learn_events as (
    select la.user_id,
           (la.created_at at time zone 'Asia/Jakarta')::date as day
      from public.learning_activities la
      join public.profiles p
        on p.id = la.user_id and p.role = 'student'
     where (la.created_at at time zone 'Asia/Jakarta')::date
           between v_start and v_today
    union
    select ea.user_id,
           (ea.created_at at time zone 'Asia/Jakarta')::date as day
      from public.exam_attempts ea
      join public.profiles p
        on p.id = ea.user_id and p.role = 'student'
     where (ea.created_at at time zone 'Asia/Jakarta')::date
           between v_start and v_today
  ),
  learn as (
    select day, count(distinct user_id)::integer as n
      from learn_events
     group by day
  ),
  exam as (
    select (ea.created_at at time zone 'Asia/Jakarta')::date as day,
           count(distinct ea.user_id)::integer as n
      from public.exam_attempts ea
      join public.profiles p
        on p.id = ea.user_id and p.role = 'student'
     where (ea.created_at at time zone 'Asia/Jakarta')::date
           between v_start and v_today
     group by 1
  ),
  series as (
    select
      d.day,
      case
        when v_recording_since is null
          or d.day < v_recording_since then null
        else coalesce(o.online_students, 0)
      end as online,
      coalesce(r.n, 0) as registrations,
      coalesce(l.n, 0) as learning,
      coalesce(e.n, 0) as exam_students
    from days d
    left join public.daily_online_stats o on o.day = d.day
    left join reg r on r.day = d.day
    left join learn l on l.day = d.day
    left join exam e on e.day = d.day
  )
  select jsonb_build_object(
    'generated_at', now(),
    'recording_since', v_recording_since,
    'today', (
      select jsonb_build_object(
        'day', day, 'online', online,
        'registrations', registrations,
        'learning', learning,
        'exam_students', exam_students)
        from series where day = v_today
    ),
    'yesterday', (
      select jsonb_build_object(
        'day', day, 'online', online,
        'registrations', registrations,
        'learning', learning,
        'exam_students', exam_students)
        from series where day = v_today - 1
    ),
    'last7', jsonb_build_object(
      -- Jumlah hitungan unik per hari selama 7 hari; siswa
      -- yang online di beberapa hari terhitung di tiap hari.
      'online_daily_sum', (
        select coalesce(sum(online), 0)::integer
          from series where day > v_today - 7
      ),
      'online_days_recorded', (
        select count(*)::integer
          from series
         where day > v_today - 7 and online is not null
      ),
      'registrations', (
        select coalesce(sum(registrations), 0)::integer
          from series where day > v_today - 7
      ),
      'learning_unique', (
        select count(distinct user_id)::integer
          from learn_events where day > v_today - 7
      ),
      'exam_unique', (
        select count(distinct ea.user_id)::integer
          from public.exam_attempts ea
          join public.profiles p
            on p.id = ea.user_id and p.role = 'student'
         where (ea.created_at at time zone 'Asia/Jakarta')::date
               > v_today - 7
      )
    ),
    'totals', jsonb_build_object(
      'total_students', (
        select count(*)::integer
          from public.profiles p
         where p.role = 'student'
      ),
      'registrations_this_month', (
        select count(*)::integer
          from public.profiles p
         where p.role = 'student'
           and (p.created_at at time zone 'Asia/Jakarta')
               >= date_trunc(
                    'month',
                    (now() at time zone 'Asia/Jakarta'))
      )
    ),
    'days', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'day', day, 'online', online,
          'registrations', registrations,
          'learning', learning,
          'exam_students', exam_students)
        order by day)
        from series
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_admin_growth_stats(integer) from public;
revoke all on function public.get_admin_growth_stats(integer) from anon;
grant execute on function public.get_admin_growth_stats(integer)
  to authenticated, service_role;
