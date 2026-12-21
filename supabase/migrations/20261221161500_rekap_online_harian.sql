-- Rekap online harian + metrik perkembangan Overview Admin
-- (21 Des 2026, perintah user: "tambahkan rekap online,
-- misalnya seharian yg online berapa jumlahnya ... agar kita
-- bisa memantau apakah berkembang atau tidak", database tidak
-- boleh bengkak).
--
-- Hemat database: SATU baris agregat per hari di
-- daily_online_stats (tanggal + jumlah siswa unik). Tidak ada
-- riwayat kehadiran per siswa/per menit. Siswa unik per hari
-- dihitung dari transisi heartbeat: touch_last_seen() hanya
-- menaikkan hitungan hari ini pada heartbeat PERTAMA seorang
-- siswa di hari itu (penanda profiles.online_counted_day
-- masih kosong atau sebelum hari ini). Heartbeat berikutnya
-- di hari yang sama tidak menaikkan lagi, dan tulisan tetap
-- di-throttle server maks. 1x per 4 menit per pengguna.
--
-- Hari pertama di-seed dari sinyal yang sudah tercatat hari
-- itu (daftar, belajar/ujian, atau heartbeat), karena
-- heartbeat baru ada sejak panel Siswa Online live sore
-- harinya; penanda online_counted_day mencegah siswa yang
-- sama terhitung lagi. Hari
-- sebelum pencatatan dimulai tidak punya data online dan
-- dilaporkan null (bukan nol) oleh RPC.
--
-- Pendaftar baru, siswa belajar, dan siswa mengerjakan ujian
-- per hari dihitung dari tabel yang sudah ada (profiles,
-- learning_activities, exam_attempts), tanpa tabel baru.

create table if not exists public.daily_online_stats (
  day date primary key,
  online_students integer not null default 0
    check (online_students >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.daily_online_stats is
  'Agregat satu baris per hari: jumlah siswa unik yang tercatat online (heartbeat) hari itu, tanggal Asia/Jakarta. Tanpa riwayat per siswa.';

alter table public.daily_online_stats enable row level security;
revoke all on table public.daily_online_stats from public;
revoke all on table public.daily_online_stats from anon;
revoke all on table public.daily_online_stats from authenticated;

alter table public.profiles
  add column if not exists online_counted_day date;

comment on column public.profiles.online_counted_day is
  'Tanggal Asia/Jakarta terakhir siswa ini terhitung di agregat daily_online_stats. Mencegah hitung dobel dalam satu hari.';

-- Seed hari pertama dari sinyal yang sudah tercatat hari ini.
with seeded as (
  select p.id
    from public.profiles p
   where p.role = 'student'
     and ((p.created_at at time zone 'Asia/Jakarta')::date
            = (now() at time zone 'Asia/Jakarta')::date
       or (p.last_seen_at at time zone 'Asia/Jakarta')::date
            = (now() at time zone 'Asia/Jakarta')::date)
  union
  select la.user_id
    from public.learning_activities la
    join public.profiles p
      on p.id = la.user_id and p.role = 'student'
   where (la.created_at at time zone 'Asia/Jakarta')::date
         = (now() at time zone 'Asia/Jakarta')::date
  union
  select ea.user_id
    from public.exam_attempts ea
    join public.profiles p
      on p.id = ea.user_id and p.role = 'student'
   where (ea.created_at at time zone 'Asia/Jakarta')::date
         = (now() at time zone 'Asia/Jakarta')::date
),
marked as (
  update public.profiles p
     set online_counted_day =
           (now() at time zone 'Asia/Jakarta')::date
    from seeded s
   where p.id = s.id
  returning p.id
)
insert into public.daily_online_stats (day, online_students)
select (now() at time zone 'Asia/Jakarta')::date,
       (select count(*) from marked)
on conflict (day) do nothing;

-- Heartbeat pengguna login + pencatatan online harian.
-- Mengembalikan true bila baris benar-benar diperbarui.
create or replace function public.touch_last_seen()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_role text;
  v_prev timestamptz;
  v_counted_day date;
  v_updated integer;
begin
  if v_uid is null then
    return false;
  end if;

  -- Kunci baris profil agar dua tab yang heartbeat bersamaan
  -- pada awal hari tidak menaikkan hitungan dua kali.
  select p.role, p.last_seen_at, p.online_counted_day
    into v_role, v_prev, v_counted_day
    from public.profiles p
   where p.id = v_uid
     for update;

  if not found then
    return false;
  end if;

  if v_prev is not null
     and v_prev >= now() - interval '4 minutes' then
    return false;
  end if;

  update public.profiles
     set last_seen_at = now(),
         online_counted_day = case
           when v_role = 'student' then v_today
           else online_counted_day
         end
   where id = v_uid;

  get diagnostics v_updated = row_count;

  -- Heartbeat pertama siswa ini hari ini: naikkan agregat.
  if v_updated > 0
     and v_role = 'student'
     and (v_counted_day is null or v_counted_day < v_today) then
    insert into public.daily_online_stats (day, online_students)
    values (v_today, 1)
    on conflict (day) do update
      set online_students =
            public.daily_online_stats.online_students + 1,
          updated_at = now();
  end if;

  return v_updated > 0;
end;
$function$;

revoke all on function public.touch_last_seen() from public;
revoke all on function public.touch_last_seen() from anon;
grant execute on function public.touch_last_seen()
  to authenticated, service_role;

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
