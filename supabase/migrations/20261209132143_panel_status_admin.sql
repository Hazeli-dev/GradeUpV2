-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/panel-status-admin/panel-status-admin.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- =====================================================
-- PANEL STATUS ADMIN: PENGGINAT PREMIUM + PROMO 100 PERTAMA
-- Hanya MEMPERLUAS get_premium_reminder_status() (admin-only,
-- read-only) dengan rincian untuk panel Overview admin:
-- terkirim per tahap 30 hari, gagal (bisa coba lagi / habis),
-- klaim menggantung, daftar jatuh tempo 7 hari (maks 10,
-- nama + tanggal saja, tanpa email), dan info cron.
-- Kunci lama dipertahankan (kompatibel). Promo memakai RPC
-- get_first100_promo_status() yang sudah ada.
-- Tidak mengubah perilaku promo/pengingat. Idempoten.
-- =====================================================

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
    'sent_by_stage_last_30_days', (
      select jsonb_build_object(
        'h7', count(*) filter (where stage = 'h7'),
        'h3', count(*) filter (where stage = 'h3'),
        'h1', count(*) filter (where stage = 'h1'),
        'expired', count(*) filter (where stage = 'expired')
      )
      from public.premium_reminder_log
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
    'failed_retryable', (
      select count(*) from public.premium_reminder_log
      where status = 'failed' and attempts < 3
    ),
    'failed_exhausted', (
      select count(*) from public.premium_reminder_log
      where status = 'failed' and attempts >= 3
    ),
    'claimed_pending', (
      select count(*) from public.premium_reminder_log
      where status = 'claimed'
    ),
    'due_next_7_days', (
      select count(*) from public.profiles p
      where p.role = 'student'
        and p.plan = 'Premium'
        and p.is_premium is true
        and p.premium_until is not null
        and ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
              between 0 and 7
    ),
    'due_next_7_days_list', coalesce((
      select jsonb_agg(item order by premium_until)
      from (
        select jsonb_build_object(
                 'display_name', coalesce(
                   nullif(btrim(p.full_name), ''),
                   nullif(btrim(p.name), ''),
                   '(tanpa nama)'),
                 'premium_until', p.premium_until,
                 'days_left',
                   (p.premium_until at time zone 'Asia/Jakarta')::date - v_today
               ) as item,
               p.premium_until
        from public.profiles p
        where p.role = 'student'
          and p.plan = 'Premium'
          and p.is_premium is true
          and p.premium_until is not null
          and ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
                between 0 and 7
        order by p.premium_until asc
        limit 10
      ) due
    ), '[]'::jsonb),
    'cron', (
      select jsonb_build_object(
        'jobname', j.jobname,
        'schedule', j.schedule,
        'active', j.active,
        'last_run_at', r.start_time,
        'last_status', r.status
      )
      from cron.job j
      left join lateral (
        select start_time, status
        from cron.job_run_details
        where jobid = j.jobid
        order by start_time desc
        limit 1
      ) r on true
      where j.jobname = 'gradeup-pengingat-premium'
      limit 1
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_premium_reminder_status()
  from public, anon;
grant execute on function public.get_premium_reminder_status()
  to authenticated;
