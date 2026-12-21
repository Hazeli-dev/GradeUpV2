-- Siswa online di Overview Admin (21 Des 2026).
--
-- Cara kerja hemat database/bandwidth (Supabase Free):
--   1. profiles.last_seen_at hanya SATU kolom timestamptz per
--      pengguna. Tidak ada tabel riwayat heartbeat, jadi ukuran
--      database tidak bertambah seiring waktu.
--   2. touch_last_seen() di-throttle DI SERVER: baris hanya
--      benar-benar ditulis bila last_seen_at kosong atau sudah
--      lebih dari 4 menit. Frontend boleh memanggil lebih sering
--      (mis. banyak tab), tulisan tetap maks. 1x per 4 menit
--      per pengguna. Trigger audit profiles hanya mencatat
--      perubahan role/premium/plan, jadi heartbeat tidak
--      membuat baris audit.
--   3. Tanpa index pada last_seen_at: tabel profiles kecil dan
--      query admin hanya berjalan saat admin membuka overview,
--      sedangkan index pada kolom yang sering di-update justru
--      menghalangi HOT update dan menambah bloat.
--   4. get_admin_online_students() hanya untuk admin, payload
--      kecil (hitungan + maks. 50 siswa aktif 15 menit).
--
-- Label jujur: "online" berarti heartbeat terakhir <= 5 menit
-- (frontend mengirim ~5 menit sekali saat tab terlihat), BUKAN
-- koneksi real-time. Siswa yang menutup tab tetap terhitung
-- sampai jendela 5/15 menit lewat.

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

comment on column public.profiles.last_seen_at is
  'Heartbeat terakhir pengguna login (di-throttle server maks. 1 tulisan per 4 menit). Dipakai panel Siswa Online admin; bukan riwayat.';

-- Heartbeat pengguna yang sedang login. Mengembalikan true bila
-- baris benar-benar diperbarui, false bila di-throttle / anon /
-- profil tidak ditemukan. Anon tidak boleh memanggil (grant di
-- bawah hanya authenticated), dan auth.uid() null tidak menulis
-- apa pun sebagai pengaman tambahan.
create or replace function public.touch_last_seen()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_updated integer;
begin
  if v_uid is null then
    return false;
  end if;

  update public.profiles
     set last_seen_at = now()
   where id = v_uid
     and (last_seen_at is null
          or last_seen_at < now() - interval '4 minutes');

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$function$;

revoke all on function public.touch_last_seen() from public;
revoke all on function public.touch_last_seen() from anon;
grant execute on function public.touch_last_seen()
  to authenticated, service_role;

-- Daftar siswa aktif untuk admin: hitungan 5 menit ("online")
-- dan 15 menit, plus daftar maks. 50 siswa aktif 15 menit
-- terakhir (nama, label kelas, terakhir aktif). Hanya role
-- student; akun admin tidak dihitung sebagai siswa online.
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
          and p.last_seen_at >= v_now - interval '15 minutes'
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
