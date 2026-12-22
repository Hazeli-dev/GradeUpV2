-- Penanda siswa belum pernah belajar untuk pantauan admin.
--
-- Definisi "belum pernah belajar": siswa (role student) yang belum
-- memiliki satu pun baris di learning_activities, exam_attempts,
-- dan lesson_assessment_attempts. Dihitung dari data yang sudah ada
-- (NOT EXISTS, memakai index user_id yang sudah tersedia di ketiga
-- tabel); tidak ada tabel/kolom baru sehingga database tidak membengkak.
--
-- RPC ini menggantikan tarik-daftar-profil + hitungan statistik
-- terpisah di halaman Manajemen Pengguna dengan satu panggilan:
-- baris halaman aktif (termasuk penanda never_started dan umur akun
-- account_age_days sejak created_at), total hasil filter, dan
-- statistik ringkasan termasuk jumlah belum pernah belajar
-- keseluruhan, yang umurnya >7 hari, dan yang >30 hari.
-- Umur akun = hari penuh sejak tanggal daftar (floor), sehingga
-- ">7 hari" berarti minimal 8 hari penuh dan selaras dengan angka
-- umur yang ditampilkan di daftar.
--
-- Saat filter belum-pernah-belajar aktif, urutan dibalik menjadi
-- terdaftar paling lama dulu agar yang paling perlu dipantau tampil
-- di atas; tanpa filter urutan tetap terbaru dulu seperti semula.

CREATE OR REPLACE FUNCTION public.get_admin_users_page(
  p_search text DEFAULT NULL,
  p_never_started_only boolean DEFAULT false,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_now timestamptz := now();
  v_never_only boolean := coalesce(p_never_started_only, false);
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat daftar pengguna.';
  end if;

  if v_search is not null then
    v_pattern := '%' || replace(replace(replace(
      v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  with base as (
    select
      p.id,
      p.email,
      p.full_name,
      p.name,
      p.role,
      p.plan,
      p.is_premium,
      p.premium_until,
      p.total_xp,
      p.all_time_xp,
      p.level,
      p.education_level,
      p.grade,
      p.class,
      p.school,
      p.created_at,
      (
        p.role = 'student'
        and not exists (
          select 1 from public.learning_activities la
          where la.user_id = p.id
        )
        and not exists (
          select 1 from public.exam_attempts ea
          where ea.user_id = p.id
        )
        and not exists (
          select 1 from public.lesson_assessment_attempts laa
          where laa.user_id = p.id
        )
      ) as never_started,
      case
        when p.created_at is null then null
        else greatest(
          0,
          floor(extract(epoch from v_now - p.created_at) / 86400)::integer
        )
      end as account_age_days
    from public.profiles p
  ),
  filtered as (
    select *
    from base
    where (not v_never_only or never_started)
      and (
        v_pattern is null
        or full_name ilike v_pattern escape '\'
        or email ilike v_pattern escape '\'
      )
  )
  select jsonb_build_object(
    'generated_at', v_now,
    'total_matching', (select count(*) from filtered),
    'stats', jsonb_build_object(
      'total', (select count(*) from base),
      'premium', (
        select count(*) from base
        where role <> 'admin'
          and plan = 'Premium'
          and is_premium
          and premium_until > v_now
      ),
      'admin', (select count(*) from base where role = 'admin'),
      'total_students', (
        select count(*) from base where role = 'student'
      ),
      'never_started', (
        select count(*) from base where never_started
      ),
      'never_started_over_7d', (
        select count(*) from base
        where never_started and account_age_days > 7
      ),
      'never_started_over_30d', (
        select count(*) from base
        where never_started and account_age_days > 30
      )
    ),
    'users', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'email', page.email,
          'full_name', page.full_name,
          'name', page.name,
          'role', page.role,
          'plan', page.plan,
          'is_premium', page.is_premium,
          'premium_until', page.premium_until,
          'total_xp', page.total_xp,
          'all_time_xp', page.all_time_xp,
          'level', page.level,
          'education_level', page.education_level,
          'grade', page.grade,
          'class', page.class,
          'school', page.school,
          'created_at', page.created_at,
          'never_started', page.never_started,
          'account_age_days', page.account_age_days
        )
        order by
          case when v_never_only then page.created_at end asc nulls last,
          case when not v_never_only then page.created_at end desc nulls last,
          page.id
      )
      from (
        select *
        from filtered
        order by
          case when v_never_only then created_at end asc nulls last,
          case when not v_never_only then created_at end desc nulls last,
          id
        limit v_limit
        offset v_offset
      ) page
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

REVOKE ALL ON FUNCTION public.get_admin_users_page(text, boolean, integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users_page(text, boolean, integer, integer)
  TO authenticated, service_role;
