-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/pengingat-premium/pengingat-premium.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- PENGINGAT PREMIUM AKAN BERAKHIR GRADEUP
-- Banner dashboard (frontend) + email H-7/H-3/H-1/hari berakhir.
-- Idempoten: satu email per tahap per masa Premium
-- (user_id + premium_until + stage unik). Perpanjang mengubah
-- premium_until sehingga siklus baru bisa diingatkan lagi.
-- Penjadwalan: pg_cron harian 09.00 WIB memanggil Edge Function
-- send-premium-reminders lewat pg_net, dengan secret bersama
-- dari Vault (nama: premium_reminder_cron_secret) yang nilainya
-- sama dengan Edge Function secret PREMIUM_REMINDER_CRON_SECRET.
-- Idempoten, aman dijalankan ulang.
-- =====================================================

create extension if not exists pg_net;

create table if not exists public.premium_reminder_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  premium_until timestamptz not null,
  stage text not null check (stage in ('h7', 'h3', 'h1', 'expired')),
  status text not null default 'claimed'
    check (status in ('claimed', 'sent', 'failed')),
  attempts integer not null default 1,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, premium_until, stage)
);

create index if not exists premium_reminder_log_sent_idx
  on public.premium_reminder_log (sent_at desc)
  where status = 'sent';

alter table public.premium_reminder_log enable row level security;

drop policy if exists "admin_read_premium_reminder_log"
  on public.premium_reminder_log;
create policy "admin_read_premium_reminder_log"
  on public.premium_reminder_log
  for select
  to authenticated
  using (public.is_gradeup_admin());

revoke all on public.premium_reminder_log from public, anon, authenticated;
grant select on public.premium_reminder_log to authenticated;

-- -----------------------------------------------------
-- Klaim pengingat yang jatuh tempo hari ini (Asia/Jakarta).
-- Tahap dipilih paling mendesak yang berlaku:
--   sisa 4-7 hari -> h7, sisa 2-3 hari -> h3,
--   sisa 1 hari -> h1, hari berakhir (sisa 0) -> expired.
-- Baris gagal boleh diklaim ulang maks 3 percobaan dan hanya
-- bila percobaan terakhir >20 jam lalu (tidak spam).
-- -----------------------------------------------------
create or replace function public.claim_due_premium_reminders(
  p_limit integer default 50,
  p_only_user_id uuid default null
)
returns table (
  user_id uuid,
  email text,
  name text,
  premium_until timestamptz,
  stage text,
  is_promo_free boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  -- Bersihkan catatan lama agar tabel tetap kecil (hemat Free).
  delete from public.premium_reminder_log
  where created_at < now() - interval '180 days';

  return query
  with due as (
    select
      p.id as uid,
      p.email as uemail,
      coalesce(nullif(p.full_name, ''), nullif(p.name, ''), 'Siswa GradeUp') as uname,
      p.premium_until as puntil,
      case
        when ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) <= 0 then 'expired'
        when ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) = 1 then 'h1'
        when ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) <= 3 then 'h3'
        else 'h7'
      end as ustage,
      exists (
        select 1
        from public.first100_promo_claims c
        where c.user_id = p.id
          and c.premium_until >= p.premium_until - interval '1 day'
      ) as upromo
    from public.profiles p
    where p.role = 'student'
      and p.plan = 'Premium'
      and p.is_premium is true
      and p.premium_until is not null
      and p.email is not null
      and p.email <> ''
      and (p_only_user_id is null or p.id = p_only_user_id)
      and ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
            between 0 and 7
    order by p.premium_until asc
    limit greatest(1, least(coalesce(p_limit, 50), 200))
  ),
  claimed as (
    insert into public.premium_reminder_log as log
      (user_id, premium_until, stage, status, attempts, claimed_at)
    select d.uid, d.puntil, d.ustage, 'claimed', 1, now()
    from due d
    on conflict (user_id, premium_until, stage) do update
      set status = 'claimed',
          attempts = log.attempts + 1,
          claimed_at = now(),
          last_error = null
      where log.status = 'failed'
        and log.attempts < 3
        and log.claimed_at < now() - interval '20 hours'
    returning log.user_id, log.premium_until, log.stage
  )
  select d.uid, d.uemail, d.uname, d.puntil, d.ustage, d.upromo
  from due d
  join claimed c
    on c.user_id = d.uid
   and c.premium_until = d.puntil
   and c.stage = d.ustage;
end;
$$;

revoke all on function public.claim_due_premium_reminders(integer, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_due_premium_reminders(integer, uuid)
  to service_role;

create or replace function public.finish_premium_reminder(
  p_user_id uuid,
  p_premium_until timestamptz,
  p_stage text,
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
  update public.premium_reminder_log
  set status = case when p_sent then 'sent' else 'failed' end,
      sent_at = case when p_sent then now() else sent_at end,
      last_error = case when p_sent then null else left(coalesce(p_error, 'gagal'), 500) end
  where user_id = p_user_id
    and premium_until = p_premium_until
    and stage = p_stage
    and status = 'claimed';
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.finish_premium_reminder(uuid, timestamptz, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.finish_premium_reminder(uuid, timestamptz, text, boolean, text)
  to service_role;

-- -----------------------------------------------------
-- Status sederhana untuk admin.
-- -----------------------------------------------------
create or replace function public.get_premium_reminder_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat status pengingat Premium.';
  end if;

  select jsonb_build_object(
    'sent_last_30_days', (
      select count(*) from public.premium_reminder_log
      where status = 'sent' and sent_at >= now() - interval '30 days'
    ),
    'last_sent_at', (
      select max(sent_at) from public.premium_reminder_log
      where status = 'sent'
    ),
    'failed', (
      select count(*) from public.premium_reminder_log
      where status = 'failed'
    ),
    'due_next_7_days', (
      select count(*) from public.profiles p
      where p.role = 'student'
        and p.plan = 'Premium'
        and p.is_premium is true
        and p.premium_until is not null
        and ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
              between 0 and 7
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_premium_reminder_status()
  from public, anon;
grant execute on function public.get_premium_reminder_status()
  to authenticated;

-- -----------------------------------------------------
-- Penjadwalan pg_cron -> pg_net -> Edge Function.
-- Hanya dipasang bila Vault secret premium_reminder_cron_secret
-- sudah ada; panggil ulang fungsi ini sesudah secret dibuat.
-- Jadwal 02.00 UTC = 09.00 WIB setiap hari.
-- -----------------------------------------------------
create or replace function public.schedule_premium_reminder_cron()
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
    where name = 'premium_reminder_cron_secret'
      and decrypted_secret is not null
      and decrypted_secret <> ''
  ) into v_has_secret;

  if not v_has_secret then
    raise notice 'Vault secret premium_reminder_cron_secret belum ada; cron pengingat Premium belum dipasang.';
    return false;
  end if;

  if exists (select 1 from cron.job where jobname = 'gradeup-pengingat-premium') then
    perform cron.unschedule('gradeup-pengingat-premium');
  end if;

  perform cron.schedule(
    'gradeup-pengingat-premium',
    '0 2 * * *',
    $job$
    select net.http_post(
      url := 'https://vthgikakwfqtmrqoqust.supabase.co/functions/v1/send-premium-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-gradeup-cron-secret', (
          select decrypted_secret from vault.decrypted_secrets
          where name = 'premium_reminder_cron_secret'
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

revoke all on function public.schedule_premium_reminder_cron()
  from public, anon, authenticated;

select public.schedule_premium_reminder_cron() as cron_terpasang;
