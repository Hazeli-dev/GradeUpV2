-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/paginasi-transaksi/paginasi-transaksi.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Ringkasan transaksi admin untuk paginasi server halaman Transaksi.
-- Statistik kartu + pendapatan sesuai filter dihitung di database
-- agar jujur walau transaksi di atas 1.000 baris.
-- Hanya transaksi Merchant Code Production D25895, sama seperti daftar.
create or replace function public.get_admin_transaction_summary(
  p_q text default '',
  p_status text default 'all',
  p_plan text default 'all'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_q text := trim(coalesce(p_q, ''));
  v_status text := lower(trim(coalesce(p_status, 'all')));
  v_plan text := trim(coalesce(p_plan, 'all'));
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang dapat melihat ringkasan transaksi.';
  end if;

  with base as (
    select
      pt.amount,
      lower(trim(coalesce(pt.status, ''))) as raw_status,
      case
        when lower(trim(coalesce(pt.status, ''))) in
          ('success', 'paid', 'settlement', 'completed', 'berhasil')
          then 'berhasil'
        when lower(trim(coalesce(pt.status, ''))) in
          ('refund', 'refunded', 'partial_refund')
          then 'refund'
        when lower(trim(coalesce(pt.status, ''))) in
          ('failed', 'failure', 'deny', 'denied', 'cancel', 'cancelled',
           'canceled', 'expire', 'expired', 'gagal')
          then 'gagal'
        else 'menunggu'
      end as label,
      coalesce(pp.name, 'Paket Premium') as plan_name,
      coalesce(pt.merchant_order_id, '') as order_id,
      coalesce(pr.full_name, pr.name, pr.email, '') as user_name,
      coalesce(pr.email, '') as user_email
    from public.payment_transactions pt
    left join public.premium_plans pp on pp.id = pt.plan_id
    left join public.profiles pr on pr.id = pt.user_id
    where upper(trim(coalesce(pt.raw_response ->> 'merchantCode', ''))) = 'D25895'
  ),
  filtered as (
    select *
    from base
    where (
      v_status = 'all'
      or label = v_status
      or (v_status = 'success' and label = 'berhasil')
      or (v_status = 'pending' and label = 'menunggu')
      or (v_status in ('failed', 'expired') and label = 'gagal')
    )
    and (v_plan = 'all' or plan_name = v_plan)
    and (
      v_q = ''
      or order_id ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      or user_name ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      or user_email ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
  )
  select jsonb_build_object(
    'revenue', coalesce((select sum(amount) from base where label = 'berhasil'), 0),
    'successful', (select count(*) from base where label = 'berhasil'),
    'pending', (select count(*) from base where label = 'menunggu'),
    'failed', (select count(*) from base where label = 'gagal'),
    'filtered_total', (select count(*) from filtered),
    'filtered_revenue', coalesce((select sum(amount) from filtered where label = 'berhasil'), 0)
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_admin_transaction_summary(text, text, text)
  from public, anon;
grant execute on function public.get_admin_transaction_summary(text, text, text)
  to authenticated;
