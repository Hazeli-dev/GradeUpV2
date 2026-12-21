-- Panel Siswa Online: jendela tampilan 1 jam (21 Des 2026,
-- permintaan user: "siswa aktif ini bisa gk jadi durasi
-- 1 jam? tapi tarik data otomatis tetap, cuma yang
-- ditampilkan itu jangka 1 jam").
--
-- Yang berubah hanya jendela baca get_admin_online_students():
-- hitungan dan daftar siswa kini yang aktivitas terakhirnya
-- (profiles.last_seen_at) dalam 60 menit terakhir, maks. 50
-- baris. Heartbeat siswa dan refresh panel admin tidak
-- berubah: tulisan tetap di-throttle server maks. 1x per
-- 4 menit per pengguna, tanpa tabel riwayat, jadi database
-- tidak bertambah.
--
-- Label jujur: "aktif 1 jam terakhir" berarti heartbeat
-- terakhir <= 60 menit, BUKAN koneksi real-time. Siswa yang
-- menutup tab tetap terhitung sampai jendelanya lewat.
-- Field online_5m/active_15m dipertahankan agar frontend
-- lama tetap jalan selama deploy/rollback.

create or replace function public.get_admin_online_students()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_now timestamptz := now();
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat siswa online.';
  end if;

  select jsonb_build_object(
    'generated_at', v_now,
    'online_5m', (
      select count(*)
      from public.profiles
      where role = 'student'
        and last_seen_at >= v_now - interval '5 minutes'
    ),
    'active_15m', (
      select count(*)
      from public.profiles
      where role = 'student'
        and last_seen_at >= v_now - interval '15 minutes'
    ),
    'active_60m', (
      select count(*)
      from public.profiles
      where role = 'student'
        and last_seen_at >= v_now - interval '60 minutes'
    ),
    'students', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'class_label', s.class_label,
          'last_seen_at', s.last_seen_at
        ) order by s.last_seen_at desc
      )
      from (
        select
          p.id,
          coalesce(
            nullif(btrim(p.full_name), ''),
            nullif(btrim(p.name), ''),
            p.email,
            'Siswa GradeUp'
          ) as name,
          case
            when nullif(btrim(coalesce(p.class, '')), '') is not null
              then btrim(p.class)
            when p.grade is not null
             and nullif(btrim(coalesce(p.education_level, '')), '') is not null
              then 'Kelas ' || p.grade || ' ' || btrim(p.education_level)
            when p.grade is not null
              then 'Kelas ' || p.grade
            when nullif(btrim(coalesce(p.education_level, '')), '') is not null
              then btrim(p.education_level)
            else 'Kelas belum diisi'
          end as class_label,
          p.last_seen_at
        from public.profiles p
        where p.role = 'student'
          and p.last_seen_at >= v_now - interval '60 minutes'
        order by p.last_seen_at desc
        limit 50
      ) s
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_admin_online_students() from public;
revoke all on function public.get_admin_online_students() from anon;
grant execute on function public.get_admin_online_students()
  to authenticated, service_role;
