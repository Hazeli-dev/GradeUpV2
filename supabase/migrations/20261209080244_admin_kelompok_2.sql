-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/admin-kelompok-2/admin-kelompok-2.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Admin Kelompok 2 — GradeUp (2026-12-09)
-- Panel status sistem, detail siswa, gamifikasi admin,
-- audit log admin, cabut tautan laporan orang tua.
--
-- Semua RPC admin-only: cek is_gradeup_admin() di dalam
-- fungsi SECURITY DEFINER, search_path='', REVOKE public/anon,
-- GRANT authenticated saja. Idempoten, aman dijalankan ulang.
-- Hemat database: tanpa tabel besar baru; audit log satu tabel
-- kecil dengan retensi 180 hari (cron bulanan).
-- ============================================================

-- ------------------------------------------------------------
-- 1. Tabel audit log admin
-- ------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_email text,
  action text not null,
  target text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_log_created
  on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Admin can read audit log" on public.admin_audit_log;
create policy "Admin can read audit log"
  on public.admin_audit_log
  for select
  to authenticated
  using (public.is_gradeup_admin());

-- Tidak ada tulis dari API: hanya trigger/RPC definer yang menulis.
revoke all on public.admin_audit_log from public, anon, authenticated;
grant select on public.admin_audit_log to authenticated;

-- ------------------------------------------------------------
-- 2. Pencatat audit (internal, dipakai trigger + RPC)
-- ------------------------------------------------------------
create or replace function public.admin_audit_write(
  p_action text,
  p_target text,
  p_detail jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
begin
  if v_actor is not null then
    select p.email into v_email
    from public.profiles p
    where p.id = v_actor;
  end if;

  insert into public.admin_audit_log
    (actor_id, actor_email, action, target, detail)
  values (
    v_actor,
    coalesce(v_email, case when v_actor is null then 'sistem' end),
    p_action,
    p_target,
    coalesce(p_detail, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.admin_audit_write(text, text, jsonb)
  from public, anon, authenticated;

-- ------------------------------------------------------------
-- 3. Trigger audit: profiles (role/Premium), premium_plans,
--    system_settings. Detail ringkas, tanpa rahasia.
-- ------------------------------------------------------------
create or replace function public.admin_audit_profiles_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role is distinct from new.role
     or old.is_premium is distinct from new.is_premium
     or old.premium_until is distinct from new.premium_until
     or old.plan is distinct from new.plan then
    perform public.admin_audit_write(
      'ubah_pengguna',
      coalesce(new.email, new.id::text),
      jsonb_build_object(
        'user_id', new.id,
        'role_lama', old.role, 'role_baru', new.role,
        'premium_lama', old.is_premium, 'premium_baru', new.is_premium,
        'premium_sampai_lama', old.premium_until,
        'premium_sampai_baru', new.premium_until,
        'plan_lama', old.plan, 'plan_baru', new.plan
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_admin_audit_profiles on public.profiles;
create trigger trg_admin_audit_profiles
  after update on public.profiles
  for each row execute function public.admin_audit_profiles_trigger();

create or replace function public.admin_audit_premium_plans_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.admin_audit_write(
      'hapus_paket_premium',
      coalesce(old.name, old.id::text),
      jsonb_build_object('plan_id', old.id, 'harga', old.price,
                         'durasi_bulan', old.duration_months)
    );
    return old;
  end if;

  perform public.admin_audit_write(
    case when tg_op = 'INSERT' then 'tambah_paket_premium'
         else 'ubah_paket_premium' end,
    coalesce(new.name, new.id::text),
    jsonb_build_object(
      'plan_id', new.id,
      'harga_lama', case when tg_op = 'UPDATE' then old.price end,
      'harga_baru', new.price,
      'durasi_bulan', new.duration_months,
      'aktif', new.is_active
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_admin_audit_premium_plans on public.premium_plans;
create trigger trg_admin_audit_premium_plans
  after insert or update or delete on public.premium_plans
  for each row execute function public.admin_audit_premium_plans_trigger();

create or replace function public.admin_audit_system_settings_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.admin_audit_write(
      'hapus_pengaturan', old.key, jsonb_build_object('key', old.key));
    return old;
  end if;

  -- Hanya catat key + nama field yang berubah, bukan isi nilai
  -- (menghindari pesan/token ikut tercatat).
  perform public.admin_audit_write(
    case when tg_op = 'INSERT' then 'tambah_pengaturan'
         else 'ubah_pengaturan' end,
    new.key,
    jsonb_build_object(
      'key', new.key,
      'field', case
        when jsonb_typeof(new.value) = 'object'
          then (select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
                from jsonb_object_keys(new.value) as k)
        else '[]'::jsonb
      end
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_admin_audit_system_settings on public.system_settings;
create trigger trg_admin_audit_system_settings
  after insert or update or delete on public.system_settings
  for each row execute function public.admin_audit_system_settings_trigger();

revoke all on function public.admin_audit_profiles_trigger()
  from public, anon, authenticated;
revoke all on function public.admin_audit_premium_plans_trigger()
  from public, anon, authenticated;
revoke all on function public.admin_audit_system_settings_trigger()
  from public, anon, authenticated;

-- ------------------------------------------------------------
-- 4. Retensi audit 180 hari (cron bulanan, hemat)
-- ------------------------------------------------------------
create or replace function public.cleanup_admin_audit_log()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.admin_audit_log
  where created_at < now() - interval '180 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.cleanup_admin_audit_log()
  from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'gradeup-bersihkan-audit-log'
  ) then
    -- Tanggal 1 pukul 03.00 WIB = 20.00 UTC hari terakhir bulan lalu;
    -- disederhanakan: tanggal 1 20.00 UTC (04.00 WIB tanggal 2).
    perform cron.schedule(
      'gradeup-bersihkan-audit-log',
      '0 20 1 * *',
      'select public.cleanup_admin_audit_log()'
    );
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 5. RPC panel status sistem
-- ------------------------------------------------------------
create or replace function public.get_admin_system_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bytes bigint;
  v_limit bigint := 500::bigint * 1024 * 1024; -- Supabase Free 500 MB
  v_tables integer;
  v_rows_approx bigint;
  v_backup jsonb;
  v_cleanup_enabled boolean;
  v_cleanup_months integer;
  v_cleanup_candidates integer;
  v_cron jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat status sistem.';
  end if;

  v_bytes := pg_database_size(current_database());

  select count(*)::integer,
         coalesce(sum(greatest(c.reltuples, 0)), 0)::bigint
    into v_tables, v_rows_approx
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r';

  select s.value into v_backup
  from public.system_settings s
  where s.key = 'backup_status';

  select c.enabled, c.months into v_cleanup_enabled, v_cleanup_months
  from public.inactive_cleanup_config() c;

  select count(*)::integer into v_cleanup_candidates
  from public.inactive_cleanup_candidates(v_cleanup_months);

  select coalesce(jsonb_agg(jsonb_build_object(
           'jobname', j.jobname,
           'schedule', j.schedule,
           'active', j.active,
           'last_run_at', r.start_time,
           'last_status', r.status,
           'last_message', left(coalesce(r.return_message, ''), 200)
         ) order by j.jobname), '[]'::jsonb)
    into v_cron
  from cron.job j
  left join lateral (
    select d.start_time, d.status, d.return_message
    from cron.job_run_details d
    where d.jobid = j.jobid
    order by d.start_time desc
    limit 1
  ) r on true
  where j.jobname like 'gradeup-%';

  return jsonb_build_object(
    'database_bytes', v_bytes,
    'database_limit_bytes', v_limit,
    'database_percent', round(v_bytes::numeric * 100 / v_limit, 1),
    'database_remaining_bytes', greatest(v_limit - v_bytes, 0),
    'warning', v_bytes >= 400::bigint * 1024 * 1024,
    'public_tables', v_tables,
    'approx_rows', v_rows_approx,
    'backup_status', v_backup,
    'cleanup', jsonb_build_object(
      'enabled', v_cleanup_enabled,
      'months', v_cleanup_months,
      'candidate_count', v_cleanup_candidates
    ),
    'cron_jobs', v_cron,
    'generated_at', now()
  );
end;
$$;

-- ------------------------------------------------------------
-- 6. RPC detail siswa
-- ------------------------------------------------------------
create or replace function public.get_admin_student_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile jsonb;
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_current_streak integer := 0;
  v_longest_streak integer := 0;
  v_badges jsonb;
  v_recent jsonb;
  v_lessons_completed integer;
  v_exams_taken integer;
  v_exam_avg numeric;
  v_last_activity timestamptz;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat detail siswa.';
  end if;

  select jsonb_build_object(
           'id', p.id,
           'display_name', coalesce(nullif(btrim(p.full_name), ''),
                                    nullif(btrim(p.name), ''),
                                    p.email, '(tanpa nama)'),
           'email', p.email,
           'role', p.role,
           'plan', p.plan,
           'is_premium', p.is_premium,
           'premium_until', p.premium_until,
           'premium_active', coalesce(p.is_premium, false)
             and (p.premium_until is null or p.premium_until >= now()),
           'total_xp', coalesce(p.total_xp, 0),
           'all_time_xp', coalesce(p.all_time_xp, 0),
           'level', coalesce(p.level, 1),
           'school', p.school,
           'class', p.class,
           'education_level', p.education_level,
           'grade', p.grade,
           'avatar_url', p.avatar_url,
           'registered_at', p.created_at
         )
    into v_profile
  from public.profiles p
  where p.id = p_user_id;

  if v_profile is null then
    raise exception 'Pengguna tidak ditemukan.';
  end if;

  -- Streak: definisi sama dengan get_learning_streak().
  with days as (
    select distinct (created_at at time zone 'Asia/Jakarta')::date as d
    from public.learning_activities
    where user_id = p_user_id and status = 'completed'
    union
    select distinct (created_at at time zone 'Asia/Jakarta')::date as d
    from public.exam_attempts
    where user_id = p_user_id and status = 'completed'
  ),
  numbered as (
    select d, d - (row_number() over (order by d))::integer as grp
    from days
  ),
  runs as (
    select count(*)::integer as len, max(d) as end_d
    from numbered group by grp
  )
  select coalesce((select max(len) from runs), 0),
         coalesce((select len from runs
                   where end_d = v_today or end_d = v_today - 1
                   order by end_d desc limit 1), 0)
    into v_longest_streak, v_current_streak;

  select coalesce(jsonb_agg(jsonb_build_object(
           'badge_id', sa.badge_id,
           'title', coalesce(b.title, sa.badge_id),
           'rarity', b.rarity,
           'earned_at', sa.earned_at
         ) order by sa.earned_at desc), '[]'::jsonb)
    into v_badges
  from public.student_achievements sa
  left join public.badges b on b.id = sa.badge_id
  where sa.user_id = p_user_id;

  select count(*)::integer into v_lessons_completed
  from public.learning_activities
  where user_id = p_user_id and status = 'completed';

  select count(*)::integer,
         round(avg(score) filter (
           where coalesce(correct_count, 0) + coalesce(wrong_count, 0) > 0
         ), 1)
    into v_exams_taken, v_exam_avg
  from public.exam_attempts
  where user_id = p_user_id and status = 'completed';

  select greatest(
           (select max(created_at) from public.learning_activities
             where user_id = p_user_id),
           (select max(created_at) from public.exam_attempts
             where user_id = p_user_id)
         )
    into v_last_activity;

  select coalesce(jsonb_agg(x.item order by x.at desc), '[]'::jsonb)
    into v_recent
  from (
    select jsonb_build_object(
             'kind', 'materi',
             'title', coalesce(la.title, la.activity_type, 'Aktivitas belajar'),
             'status', la.status,
             'score', null,
             'at', la.created_at
           ) as item,
           la.created_at as at
    from public.learning_activities la
    where la.user_id = p_user_id
    union all
    select jsonb_build_object(
             'kind', 'ujian',
             'title', coalesce(ep.title, 'Paket ujian'),
             'status', ea.status,
             'score', ea.score,
             'at', ea.created_at
           ),
           ea.created_at
    from public.exam_attempts ea
    left join public.exam_packages ep on ep.id = ea.exam_id
    where ea.user_id = p_user_id
    order by at desc
    limit 10
  ) x;

  return jsonb_build_object(
    'profile', v_profile,
    'current_streak', v_current_streak,
    'longest_streak', v_longest_streak,
    'badges', v_badges,
    'lessons_completed', v_lessons_completed,
    'exams_taken', v_exams_taken,
    'exam_avg_score', v_exam_avg,
    'last_activity_at', v_last_activity,
    'recent', v_recent
  );
end;
$$;

-- ------------------------------------------------------------
-- 7. RPC gamifikasi admin + cabut tautan laporan orang tua
-- ------------------------------------------------------------
create or replace function public.get_admin_gamification()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_badges jsonb;
  v_leaderboard jsonb;
  v_season jsonb;
  v_links jsonb;
  v_links_total integer;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat gamifikasi.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id,
           'title', b.title,
           'description', b.description,
           'rarity', b.rarity,
           'xp_reward', b.xp_reward,
           'recipient_count', coalesce(cnt.total, 0),
           'last_recipient_name', last_r.display_name,
           'last_recipient_at', last_r.earned_at
         ) order by coalesce(cnt.total, 0) desc, b.title), '[]'::jsonb)
    into v_badges
  from public.badges b
  left join (
    select badge_id, count(*)::integer as total
    from public.student_achievements
    group by badge_id
  ) cnt on cnt.badge_id = b.id
  left join lateral (
    select coalesce(nullif(btrim(p.full_name), ''),
                    nullif(btrim(p.name), ''), p.email, '(tanpa nama)')
             as display_name,
           sa.earned_at
    from public.student_achievements sa
    join public.profiles p on p.id = sa.user_id
    where sa.badge_id = b.id
    order by sa.earned_at desc
    limit 1
  ) last_r on true;

  select value into v_season
  from public.system_settings
  where key = 'season_config';

  -- Papan peringkat: definisi sama dengan get_leaderboard().
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rank,
           'display_name', r.display_name,
           'email', r.email,
           'avatar_url', r.avatar_url,
           'total_xp', r.total_xp,
           'level', r.level
         ) order by r.rank), '[]'::jsonb)
    into v_leaderboard
  from (
    select p.email, p.avatar_url,
           coalesce(nullif(btrim(p.full_name), ''),
                    nullif(btrim(p.name), ''), 'Siswa GradeUp')
             as display_name,
           coalesce(p.total_xp, 0) as total_xp,
           coalesce(p.level, 1) as level,
           row_number() over (
             order by coalesce(p.total_xp, 0) desc,
                      coalesce(p.all_time_xp, 0) desc,
                      coalesce(nullif(btrim(p.full_name), ''),
                               nullif(btrim(p.name), ''),
                               'Siswa GradeUp') asc
           ) as rank
    from public.profiles p
    where p.role = 'student'
    order by rank
    limit 50
  ) r;

  select count(*)::integer into v_links_total
  from public.parent_report_links
  where revoked_at is null;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id,
           'student_name', coalesce(nullif(btrim(p.full_name), ''),
                                    nullif(btrim(p.name), ''),
                                    p.email, '(tanpa nama)'),
           'student_email', p.email,
           'created_at', l.created_at,
           -- Token tidak pernah ditampilkan utuh, hanya awalan.
           'token_prefix', left(l.token, 6) || '…',
           'last_accessed_at', null
         ) order by l.created_at desc), '[]'::jsonb)
    into v_links
  from (
    select * from public.parent_report_links
    where revoked_at is null
    order by created_at desc
    limit 100
  ) l
  join public.profiles p on p.id = l.user_id;

  return jsonb_build_object(
    'badges', v_badges,
    'season_name', v_season ->> 'season_name',
    'season_reset_at', v_season ->> 'reset_at',
    'leaderboard', v_leaderboard,
    'parent_links', v_links,
    'parent_links_total', v_links_total
  );
end;
$$;

create or replace function public.revoke_parent_report_link_admin(p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh mencabut tautan laporan.';
  end if;

  update public.parent_report_links l
     set revoked_at = now()
    from public.profiles p
   where l.id = p_link_id
     and l.revoked_at is null
     and p.id = l.user_id
  returning p.email into v_email;

  if v_email is null then
    raise exception 'Tautan tidak ditemukan atau sudah dicabut.';
  end if;

  perform public.admin_audit_write(
    'cabut_tautan_laporan_orang_tua',
    v_email,
    jsonb_build_object('link_id', p_link_id)
  );

  return jsonb_build_object('ok', true);
end;
$$;

-- ------------------------------------------------------------
-- 8. RPC daftar audit log (paginasi)
-- ------------------------------------------------------------
create or replace function public.get_admin_audit_log(
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(100, greatest(1, coalesce(p_limit, 100)));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_entries jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat audit log.';
  end if;

  select count(*)::integer into v_total
  from public.admin_audit_log;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id,
           'actor_email', a.actor_email,
           'action', a.action,
           'target', a.target,
           'detail', a.detail,
           'created_at', a.created_at
         ) order by a.created_at desc), '[]'::jsonb)
    into v_entries
  from (
    select * from public.admin_audit_log
    order by created_at desc
    limit v_limit offset v_offset
  ) a;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'entries', v_entries
  );
end;
$$;

-- ------------------------------------------------------------
-- 9. Hak akses RPC
-- ------------------------------------------------------------
revoke all on function public.get_admin_system_status() from public, anon;
revoke all on function public.get_admin_student_detail(uuid) from public, anon;
revoke all on function public.get_admin_gamification() from public, anon;
revoke all on function public.revoke_parent_report_link_admin(uuid) from public, anon;
revoke all on function public.get_admin_audit_log(integer, integer) from public, anon;

grant execute on function public.get_admin_system_status() to authenticated;
grant execute on function public.get_admin_student_detail(uuid) to authenticated;
grant execute on function public.get_admin_gamification() to authenticated;
grant execute on function public.revoke_parent_report_link_admin(uuid) to authenticated;
grant execute on function public.get_admin_audit_log(integer, integer) to authenticated;
