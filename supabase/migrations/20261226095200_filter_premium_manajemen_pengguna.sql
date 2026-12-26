-- Filter status dan sisa masa Premium di Manajemen Pengguna.
--
-- Pemilik meminta filter Premium/Free dan sisa Premium (di bawah
-- 7 hari, 30 hari, beberapa bulan). Filter dikerjakan di server
-- karena daftar berpaginasi dan CSV mengambil bertahap dari RPC
-- yang sama; menyaring di klien akan merusak paginasi dan ekspor.
--
-- Definisi kanonik yang dipertahankan (sama dengan Overview dan
-- Laporan): Premium aktif = bukan admin, plan Premium, is_premium,
-- premium_until > now(). Premium Dijeda = bukan admin, is_premium,
-- premium_until null (30 hari mulai login pertama) dan hanya masuk
-- kategori dijeda, bukan rentang hari. Free = bukan admin, bukan
-- Premium aktif, dan bukan Premium Dijeda.
-- Rentang sisa dihitung dari premium_until terhadap now():
-- le7: <= 7 hari; 8_30: > 7 dan <= 30 hari;
-- 1_3m: > 30 dan <= 90 hari; gt3m: > 90 hari.
-- Filter rentang dan Premium aktif diurutkan premium_until
-- terdekat dulu agar yang paling mendesak tampil di atas.
-- Statistik per kategori dihitung dalam query yang sama dari
-- profiles, tanpa tabel/kolom baru.
--
-- Parameter baru p_premium_filter berdefault 'all' sehingga
-- frontend lama yang memanggil 4 parameter tetap bekerja selama
-- deploy; fungsi 4 parameter lama dihapus agar tidak ambigu.

DROP FUNCTION IF EXISTS public.get_admin_users_page(text, boolean, integer, integer);

CREATE OR REPLACE FUNCTION public.get_admin_users_page(
  p_search text DEFAULT NULL,
  p_never_started_only boolean DEFAULT false,
  p_premium_filter text DEFAULT 'all',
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
  v_premium_filter text := coalesce(nullif(btrim(coalesce(p_premium_filter, '')), ''), 'all');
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
      end as account_age_days,
      (
        p.role <> 'admin'
        and p.plan = 'Premium'
        and p.is_premium
        and p.premium_until > v_now
      ) as premium_active,
      (
        p.role <> 'admin'
        and p.is_premium
        and p.premium_until is null
      ) as premium_paused
    from public.profiles p
  ),
  filtered as (
    select *
    from base
    where (not v_never_only or never_started)
      and (
        v_premium_filter = 'all'
        or (v_premium_filter = 'premium' and premium_active)
        or (v_premium_filter = 'paused' and premium_paused)
        or (
          v_premium_filter = 'free'
          and role <> 'admin'
          and not premium_active
          and not premium_paused
        )
        or (
          v_premium_filter = 'le7'
          and premium_active
          and premium_until <= v_now + interval '7 days'
        )
        or (
          v_premium_filter = 'd8_30'
          and premium_active
          and premium_until > v_now + interval '7 days'
          and premium_until <= v_now + interval '30 days'
        )
        or (
          v_premium_filter = 'm1_3'
          and premium_active
          and premium_until > v_now + interval '30 days'
          and premium_until <= v_now + interval '90 days'
        )
        or (
          v_premium_filter = 'gt3m'
          and premium_active
          and premium_until > v_now + interval '90 days'
        )
      )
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
      'premium_paused', (
        select count(*) from base where premium_paused
      ),
      'free', (
        select count(*) from base
        where role <> 'admin'
          and not premium_active
          and not premium_paused
      ),
      'premium_le7', (
        select count(*) from base
        where premium_active
          and premium_until <= v_now + interval '7 days'
      ),
      'premium_8_30', (
        select count(*) from base
        where premium_active
          and premium_until > v_now + interval '7 days'
          and premium_until <= v_now + interval '30 days'
      ),
      'premium_1_3m', (
        select count(*) from base
        where premium_active
          and premium_until > v_now + interval '30 days'
          and premium_until <= v_now + interval '90 days'
      ),
      'premium_gt3m', (
        select count(*) from base
        where premium_active
          and premium_until > v_now + interval '90 days'
      ),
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
          case
            when v_premium_filter in ('premium', 'le7', 'd8_30', 'm1_3', 'gt3m')
              then page.premium_until
          end asc nulls last,
          case when v_never_only then page.created_at end asc nulls last,
          case when not v_never_only then page.created_at end desc nulls last,
          page.id
      )
      from (
        select *
        from filtered
        order by
          case
            when v_premium_filter in ('premium', 'le7', 'd8_30', 'm1_3', 'gt3m')
              then premium_until
          end asc nulls last,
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

REVOKE ALL ON FUNCTION public.get_admin_users_page(text, boolean, text, integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users_page(text, boolean, text, integer, integer)
  TO authenticated, service_role;
