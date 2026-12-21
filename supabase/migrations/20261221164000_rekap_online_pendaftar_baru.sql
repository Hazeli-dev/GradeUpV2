-- Pendaftar baru langsung terhitung online pada hari
-- pendaftarannya (lanjutan rekap online harian 21 Des 2026):
-- siswa yang baru daftar jelas sedang online, jadi jangan
-- menunggu heartbeat pertamanya. Penanda online_counted_day
-- diisi sejak profil dibuat agar heartbeat di hari yang sama
-- tidak menaikkan hitungan lagi.

create or replace function public.mark_online_on_register()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.role = 'student' then
    new.online_counted_day :=
      (now() at time zone 'Asia/Jakarta')::date;
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_mark_online_on_register
  on public.profiles;
create trigger trg_mark_online_on_register
  before insert on public.profiles
  for each row
  execute function public.mark_online_on_register();

create or replace function public.count_online_on_register()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.role = 'student' then
    insert into public.daily_online_stats (day, online_students)
    values ((now() at time zone 'Asia/Jakarta')::date, 1)
    on conflict (day) do update
      set online_students =
            public.daily_online_stats.online_students + 1,
          updated_at = now();
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_count_online_on_register
  on public.profiles;
create trigger trg_count_online_on_register
  after insert on public.profiles
  for each row
  execute function public.count_online_on_register();

-- Siswa yang daftar hari ini sesudah seed tetapi sebelum
-- pemicu ini ada: hitung sekali dan tandai.
with missed as (
  update public.profiles p
     set online_counted_day =
           (now() at time zone 'Asia/Jakarta')::date
   where p.role = 'student'
     and (p.created_at at time zone 'Asia/Jakarta')::date
         = (now() at time zone 'Asia/Jakarta')::date
     and (p.online_counted_day is null
          or p.online_counted_day
             < (now() at time zone 'Asia/Jakarta')::date)
  returning p.id
)
insert into public.daily_online_stats (day, online_students)
select (now() at time zone 'Asia/Jakarta')::date,
       (select count(*) from missed)
on conflict (day) do update
  set online_students =
        public.daily_online_stats.online_students
        + excluded.online_students,
      updated_at = now();
