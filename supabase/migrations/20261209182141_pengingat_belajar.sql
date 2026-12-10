-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/pengingat-belajar/pengingat-belajar.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- PENGINGAT BELAJAR HEMAT KUOTA GRADEUP
-- Resend Free: 100 email/hari (UTC), 3.000/bulan, dipakai
-- bersama bukti bayar + pengingat Premium + kontak.
-- Rancangan hemat:
-- - Maksimal 1 email pengingat belajar per siswa per minggu
--   (log unik user_id + week_start Senin Asia/Jakarta).
-- - Hanya diklaim Jumat/Sabtu/Minggu 09.00 WIB (menjelang
--   akhir minggu), bukan tiap hari.
-- - Pemicu: (a) punya target mingguan dan belum tercapai, atau
--   (b) tanpa target tetapi streak >= 3 hari terancam putus
--   (belum belajar hari ini). Siswa yang targetnya sudah
--   tercapai TIDAK dikirimi. Siswa yang baru daftar hari ini
--   tidak dikirimi. Toggle mati tidak dikirimi.
-- - Batas global maks 50 percobaan kirim per hari agar
--   menyisakan kuota bukti bayar; sisanya menyebar ke hari
--   berikutnya (Sabtu/Minggu) selama minggu belum berakhir.
-- - Gagal: coba lagi maks 3 percobaan, jeda >20 jam, tetap
--   dalam minggu yang sama dan tetap kena batas harian.
-- - Log >180 hari dibersihkan saat klaim (hemat Free).
-- Penjadwalan: pg_cron harian 09.00 WIB memanggil Edge
-- Function send-learning-reminders lewat pg_net, secret
-- bersama dari Vault (learning_reminder_cron_secret) yang
-- nilainya sama dengan Edge Function secret
-- LEARNING_REMINDER_CRON_SECRET. Pimpinan yang membuat
-- secret; nilai tidak ditulis di file/chat mana pun.
-- Idempoten, aman dijalankan ulang.
-- =====================================================

create extension if not exists pg_net;

-- Toggle siswa. Bawaan menyala, tetapi email hanya terkirim
-- bila pemicu di atas terpenuhi (punya target belum tercapai
-- atau streak >= 3 terancam) — siswa tanpa target dan tanpa
-- streak tidak pernah menerima email ini.
alter table public.profiles
  add column if not exists learning_reminder_enabled boolean
    not null default true;

-- Token tautan berhenti di email (tanpa login). Token hanya
-- dikembalikan RPC klaim ke Edge Function (service_role);
-- siswa hanya bisa membaca profilnya sendiri lewat RLS.
alter table public.profiles
  add column if not exists learning_reminder_token uuid
    not null default gen_random_uuid();

create unique index if not exists profiles_learning_reminder_token_idx
  on public.profiles (learning_reminder_token);

grant update (learning_reminder_enabled) on public.profiles
  to authenticated;

create table if not exists public.learning_reminder_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  week_start date not null,
  trigger_reason text not null
    check (trigger_reason in ('target', 'streak')),
  status text not null default 'claimed'
    check (status in ('claimed', 'sent', 'failed')),
  attempts integer not null default 1,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create index if not exists learning_reminder_log_week_idx
  on public.learning_reminder_log (week_start, status);

alter table public.learning_reminder_log enable row level security;

drop policy if exists "admin_read_learning_reminder_log"
  on public.learning_reminder_log;
create policy "admin_read_learning_reminder_log"
  on public.learning_reminder_log
  for select
  to authenticated
  using (public.is_gradeup_admin());

revoke all on public.learning_reminder_log
  from public, anon, authenticated;
grant select on public.learning_reminder_log to authenticated;

-- -----------------------------------------------------
-- Berhenti lewat tautan email (tanpa login).
-- -----------------------------------------------------
create or replace function public.unsubscribe_learning_reminder(
  p_token uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if p_token is null then
    return false;
  end if;
  update public.profiles
  set learning_reminder_enabled = false
  where learning_reminder_token = p_token
    and role = 'student';
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.unsubscribe_learning_reminder(uuid)
  from public;
grant execute on function public.unsubscribe_learning_reminder(uuid)
  to anon, authenticated;

-- -----------------------------------------------------
-- Klaim pengingat belajar yang jatuh tempo.
-- p_only_user_id (uji aman pimpinan, tetap butuh secret
-- cron di Edge Function) melewati batas hari Jumat-Minggu
-- dan batas harian, tetapi TIDAK melewati toggle, target
-- tercapai, baru daftar hari ini, dan idempotensi mingguan.
-- -----------------------------------------------------
create or replace function public.claim_due_learning_reminders(
  p_limit integer default 50,
  p_only_user_id uuid default null
)
returns table (
  user_id uuid,
  email text,
  name text,
  week_start date,
  trigger_reason text,
  weekly_target integer,
  progress_this_week integer,
  days_left integer,
  streak_days integer,
  weakest_topic text,
  unsubscribe_token uuid
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_monday date :=
    (date_trunc('week', (now() at time zone 'Asia/Jakarta')))::date;
  v_dow integer := extract(isodow from v_today)::integer;
  v_sent_today integer;
  v_limit integer;
begin
  -- Bersihkan catatan lama agar tabel tetap kecil (hemat Free).
  delete from public.learning_reminder_log
  where created_at < now() - interval '180 days';

  -- Hanya Jumat (5), Sabtu (6), Minggu (7) Asia/Jakarta.
  if p_only_user_id is null and v_dow < 5 then
    return;
  end if;

  -- Batas global 50 percobaan/hari (klaim hari ini dihitung,
  -- termasuk yang gagal, agar kuota Resend tidak terkuras).
  select count(*) into v_sent_today
  from public.learning_reminder_log
  where (claimed_at at time zone 'Asia/Jakarta')::date = v_today;

  if p_only_user_id is not null then
    v_limit := 1;
  else
    v_limit := least(
      greatest(1, least(coalesce(p_limit, 50), 50)),
      50 - coalesce(v_sent_today, 0)
    );
    if v_limit <= 0 then
      return;
    end if;
  end if;

  return query
  with candidates as (
    select
      p.id as uid,
      p.email as uemail,
      coalesce(nullif(p.full_name, ''), nullif(p.name, ''),
               'Siswa GradeUp') as uname,
      p.weekly_target as utarget,
      p.learning_reminder_token as utoken,
      prog.total as uprogress,
      streak.streak_days as ustreak,
      streak.learned_today as ulearned_today,
      weak.topic as uweakest
    from public.profiles p
    cross join lateral (
      select
        (select count(*) from public.learning_activities la
          where la.user_id = p.id and la.status = 'completed'
            and (coalesce(la.ended_at, la.created_at)
                   at time zone 'Asia/Jakarta')::date >= v_monday)
        +
        (select count(*) from public.exam_attempts ea
          where ea.user_id = p.id and ea.status = 'completed'
            and (ea.created_at at time zone 'Asia/Jakarta')::date
                  >= v_monday)
        as total
    ) prog
    cross join lateral (
      with days as (
        select distinct d from (
          select (coalesce(la.ended_at, la.created_at)
                    at time zone 'Asia/Jakarta')::date as d
          from public.learning_activities la
          where la.user_id = p.id and la.status = 'completed'
            and (coalesce(la.ended_at, la.created_at)
                   at time zone 'Asia/Jakarta')::date
                  >= v_today - 61
          union
          select (ea.created_at at time zone 'Asia/Jakarta')::date
          from public.exam_attempts ea
          where ea.user_id = p.id and ea.status = 'completed'
            and (ea.created_at at time zone 'Asia/Jakarta')::date
                  >= v_today - 61
        ) raw
      )
      select
        exists (select 1 from days where d = v_today)
          as learned_today,
        coalesce((
          select max(g) from generate_series(1, 60) g
          where (select count(*) from days
                 where d between v_today - g and v_today - 1) = g
        ), 0) as streak_days
    ) streak
    left join lateral (
      -- Topik terlemah: paket ujian (judul = nama topik),
      -- percobaan terakhir per paket, dijawab >= 5 soal dan
      -- benar < 80%. Sejalan definisi peta penguasaan.
      select ep.title as topic
      from (
        select distinct on (ea.exam_id)
          ea.exam_id, ea.correct_count, ea.wrong_count
        from public.exam_attempts ea
        where ea.user_id = p.id
          and ea.status = 'completed'
          and ea.exam_id is not null
        order by ea.exam_id, ea.created_at desc
      ) latest
      join public.exam_packages ep on ep.id = latest.exam_id
      where coalesce(latest.correct_count, 0)
              + coalesce(latest.wrong_count, 0) >= 5
        and latest.correct_count::numeric
              / nullif(latest.correct_count + latest.wrong_count, 0)
              < 0.8
      order by latest.correct_count::numeric
                 / nullif(latest.correct_count
                            + latest.wrong_count, 0) asc
      limit 1
    ) weak on true
    where p.role = 'student'
      and p.learning_reminder_enabled is true
      and p.email is not null
      and p.email <> ''
      and (p.created_at at time zone 'Asia/Jakarta')::date < v_today
      and (p_only_user_id is null or p.id = p_only_user_id)
      and (
        (p.weekly_target is not null and prog.total < p.weekly_target)
        or
        (p.weekly_target is null
          and streak.streak_days >= 3
          and not streak.learned_today)
      )
  ),
  due as (
    select
      c.*,
      case when c.utarget is not null then 'target'
           else 'streak' end as ureason
    from candidates c
    order by
      -- Yang paling dekat mencapai target didahulukan bila
      -- kuota harian terbatas; pemicu streak sesudahnya.
      case when c.utarget is null then 1 else 0 end,
      (c.utarget - c.uprogress) asc nulls last,
      c.ustreak desc
    limit v_limit
  ),
  claimed as (
    insert into public.learning_reminder_log as log
      (user_id, week_start, trigger_reason, status,
       attempts, claimed_at)
    select d.uid, v_monday, d.ureason, 'claimed', 1, now()
    from due d
    on conflict (user_id, week_start) do update
      set status = 'claimed',
          trigger_reason = excluded.trigger_reason,
          attempts = log.attempts + 1,
          claimed_at = now(),
          last_error = null
      where log.status = 'failed'
        and log.attempts < 3
        and log.claimed_at < now() - interval '20 hours'
    returning log.user_id
  )
  select
    d.uid,
    d.uemail,
    d.uname,
    v_monday,
    d.ureason,
    d.utarget,
    d.uprogress::integer,
    greatest(0, (v_monday + 6) - v_today),
    d.ustreak::integer,
    d.uweakest,
    d.utoken
  from due d
  join claimed c on c.user_id = d.uid;
end;
$$;

revoke all on function
  public.claim_due_learning_reminders(integer, uuid)
  from public, anon, authenticated;
grant execute on function
  public.claim_due_learning_reminders(integer, uuid)
  to service_role;

create or replace function public.finish_learning_reminder(
  p_user_id uuid,
  p_week_start date,
  p_sent boolean,
  p_error text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  update public.learning_reminder_log
  set status = case when p_sent then 'sent' else 'failed' end,
      sent_at = case when p_sent then now() else sent_at end,
      last_error = case when p_sent then null
                        else left(coalesce(p_error, 'gagal'), 500) end
  where user_id = p_user_id
    and week_start = p_week_start
    and status = 'claimed';
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function
  public.finish_learning_reminder(uuid, date, boolean, text)
  from public, anon, authenticated;
grant execute on function
  public.finish_learning_reminder(uuid, date, boolean, text)
  to service_role;

-- -----------------------------------------------------
-- Status ringkas untuk admin (panel status).
-- -----------------------------------------------------
create or replace function public.get_learning_reminder_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_monday date :=
    (date_trunc('week', (now() at time zone 'Asia/Jakarta')))::date;
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception
      'Hanya admin yang boleh melihat status pengingat belajar.';
  end if;

  select jsonb_build_object(
    'sent_this_week', (
      select count(*) from public.learning_reminder_log
      where status = 'sent' and week_start = v_monday
    ),
    'failed_this_week', (
      select count(*) from public.learning_reminder_log
      where status = 'failed' and week_start = v_monday
    ),
    'sent_last_30_days', (
      select count(*) from public.learning_reminder_log
      where status = 'sent'
        and sent_at >= now() - interval '30 days'
    ),
    'last_sent_at', (
      select max(sent_at) from public.learning_reminder_log
      where status = 'sent'
    ),
    'claimed_today', (
      select count(*) from public.learning_reminder_log
      where (claimed_at at time zone 'Asia/Jakarta')::date = v_today
    ),
    'daily_cap', 50,
    'students_enabled_with_target', (
      select count(*) from public.profiles
      where role = 'student'
        and learning_reminder_enabled is true
        and weekly_target is not null
    ),
    'cron', (
      select jsonb_build_object(
        'schedule', j.schedule,
        'active', j.active,
        'last_run_at', (
          select max(d.start_time) from cron.job_run_details d
          where d.jobid = j.jobid
        ),
        'last_status', (
          select d.status from cron.job_run_details d
          where d.jobid = j.jobid
          order by d.start_time desc limit 1
        )
      )
      from cron.job j
      where j.jobname = 'gradeup-pengingat-belajar'
      limit 1
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_learning_reminder_status()
  from public, anon;
grant execute on function public.get_learning_reminder_status()
  to authenticated;

-- -----------------------------------------------------
-- Penjadwalan pg_cron -> pg_net -> Edge Function.
-- Hanya dipasang bila Vault secret
-- learning_reminder_cron_secret sudah ada; panggil ulang
-- fungsi ini sesudah secret dibuat.
-- Jadwal 02.00 UTC = 09.00 WIB setiap hari; RPC klaim
-- sendiri yang membatasi hanya Jumat-Minggu.
-- -----------------------------------------------------
create or replace function public.schedule_learning_reminder_cron()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has_secret boolean;
begin
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'learning_reminder_cron_secret'
      and decrypted_secret is not null
      and decrypted_secret <> ''
  ) into v_has_secret;

  if not v_has_secret then
    raise notice
      'Vault secret learning_reminder_cron_secret belum ada; cron pengingat belajar belum dipasang.';
    return false;
  end if;

  if exists (select 1 from cron.job
             where jobname = 'gradeup-pengingat-belajar') then
    perform cron.unschedule('gradeup-pengingat-belajar');
  end if;

  perform cron.schedule(
    'gradeup-pengingat-belajar',
    '0 2 * * *',
    $job$
    select net.http_post(
      url := 'https://vthgikakwfqtmrqoqust.supabase.co/functions/v1/send-learning-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-gradeup-cron-secret', (
          select decrypted_secret from vault.decrypted_secrets
          where name = 'learning_reminder_cron_secret'
          limit 1
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
    $job$
  );

  return true;
end;
$$;

revoke all on function public.schedule_learning_reminder_cron()
  from public, anon, authenticated;

select public.schedule_learning_reminder_cron() as cron_terpasang;
