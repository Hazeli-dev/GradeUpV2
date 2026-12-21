-- Hitungan kursus terbit untuk beranda/halaman harga.
-- Count langsung dari client (head + count exact) terbukti
-- mengembalikan 0/null untuk pengunjung anonim padahal
-- kursusnya ada, sehingga beranda menampilkan "0 kursus
-- gratis". RPC agregat security definer seperti
-- get_published_exam_package_count mengembalikan angka
-- pasti tanpa membuka baris tabel.
create or replace function public.get_published_course_counts()
returns table (courses integer, free_courses integer)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    count(*)::integer as courses,
    count(*) filter (where c.premium is false)::integer as free_courses
  from public.courses c
  where c.status = 'Published';
$function$;

revoke all on function public.get_published_course_counts() from public;
grant execute on function public.get_published_course_counts() to anon, authenticated, service_role;
