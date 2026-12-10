-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/pembayaran-wajib/pembayaran-wajib.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Perbaikan wajib pembayaran Premium — GradeUp
-- Keputusan user (2026-12-09): "Bereskan perbaikan wajib
-- pembayaran". Promo 100 pendaftar pertama BELUM diputuskan —
-- file ini tidak menyentuh promo apa pun selain membebaskan
-- reservasi promo dari transaksi yang kedaluwarsa.
--
-- Isi:
--   1. expire_stale_pending_payments(): transaksi Duitku
--      pending berumur > 1 hari menjadi kedaluwarsa
--      (invoice Duitku sendiri kedaluwarsa 60 menit).
--      Konvensi status yang sudah dipakai data/kode:
--        transactions.status         -> 'expire'
--          (10 baris lama berstatus ini; trigger
--           trg_duitku_redemption_status membebaskan
--           reservasi promo reserved -> cancelled)
--        payment_transactions.status -> 'expired'
--          (opsi status halaman Transaksi admin + badge)
--      Transaksi sukses/gagal tidak disentuh, tidak ada
--      baris dihapus. Transaksi era Midtrans tidak disentuh.
--   2. pg_cron harian gradeup-kedaluwarsa-pending
--      02.30 WIB (19.30 UTC).
--   3. admin_reconcile_duitku_payment(): dipakai Edge
--      Function admin-check-payment (service_role saja)
--      setelah Duitku menyatakan transaksi LUNAS. Bila
--      transaksi lokal sudah terlanjur expire/failed
--      padahal uang masuk, status dibuka kembali ke
--      pending lalu diproses lewat jalur aktivasi yang
--      sudah terbukti (process_duitku_callback, idempoten)
--      — bukan jalur aktivasi kedua. Tercatat di audit log.
--
-- Dampak jalan pertama (dihitung read-only 2026-12-09):
--   13 payment_transactions pending > 1 hari -> expired
--   11 transactions Duitku pending > 1 hari -> expire
--    0 reservasi promo reserved pada transaksi itu
--    4 transactions Midtrans pending dibiarkan (era lama)
--
-- Idempoten: aman dijalankan ulang.
-- ============================================================

-- 1. Kedaluwarsa pending otomatis (internal, cron) ----------
create or replace function public.expire_stale_pending_payments()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transactions integer := 0;
  v_payments integer := 0;
  v_promo integer := 0;
begin
  -- Transaksi utama Duitku: pending > 1 hari -> expire.
  -- Trigger trg_duitku_redemption_status membebaskan
  -- reservasi promo (reserved -> cancelled).
  with kedaluwarsa as (
    update public.transactions
       set status = 'expire'
     where payment_provider = 'duitku'
       and status = 'pending'
       and paid_at is null
       and created_at < now() - interval '1 day'
    returning invoice_number
  )
  select count(*) into v_transactions from kedaluwarsa;

  -- Jaga-jaga bila trigger tidak ada di lingkungan lain:
  -- bebaskan reservasi promo transaksi yang baru expire.
  update public.promo_redemptions r
     set status = 'cancelled'
    from public.transactions t
   where r.invoice_number = t.invoice_number
     and r.status = 'reserved'
     and t.payment_provider = 'duitku'
     and t.status = 'expire'
     and t.paid_at is null;
  get diagnostics v_promo = row_count;

  -- Detail pembayaran: pending > 1 hari -> expired.
  update public.payment_transactions
     set status = 'expired',
         updated_at = now()
   where status = 'pending'
     and created_at < now() - interval '1 day';
  get diagnostics v_payments = row_count;

  return jsonb_build_object(
    'transactions_expired', v_transactions,
    'payment_transactions_expired', v_payments,
    'promo_reservations_released', v_promo
  );
end;
$$;

revoke all on function public.expire_stale_pending_payments() from public;
revoke all on function public.expire_stale_pending_payments() from anon, authenticated;

-- 2. Jadwal harian 02.30 WIB = 19.30 UTC --------------------
do $$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'gradeup-kedaluwarsa-pending'
  ) then
    perform cron.schedule(
      'gradeup-kedaluwarsa-pending',
      '30 19 * * *',
      'select public.expire_stale_pending_payments()'
    );
  end if;
end;
$$;

-- 3. Rekonsiliasi: Duitku lunas, lokal belum ----------------
-- Hanya service_role (Edge Function admin-check-payment,
-- yang sudah memverifikasi pemanggil adalah admin dan
-- menginquiry status ke Duitku dengan signature MD5).
create or replace function public.admin_reconcile_duitku_payment(
  p_invoice_number text,
  p_reference text,
  p_amount numeric,
  p_payment_method text,
  p_raw_response jsonb,
  p_actor_id uuid,
  p_actor_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transaction record;
  v_result jsonb;
  v_dibuka_kembali boolean := false;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Unauthorized';
  end if;

  select *
    into v_transaction
    from public.transactions
   where invoice_number = btrim(p_invoice_number)
     and payment_provider = 'duitku'
   for update;

  if not found then
    raise exception 'Transaction not found';
  end if;

  if v_transaction.amount is distinct from p_amount then
    raise exception 'Payment amount mismatch';
  end if;

  if v_transaction.paid_at is not null then
    v_result := jsonb_build_object(
      'success', true,
      'already_processed', true,
      'invoice_number', p_invoice_number
    );
  else
    -- Uang terbukti masuk di Duitku tetapi lokal sudah
    -- expire/failed (mis. callback hilang lalu dibersihkan
    -- cron kedaluwarsa): buka kembali ke pending supaya
    -- jalur aktivasi resmi bisa memprosesnya.
    if lower(coalesce(v_transaction.status, '')) in ('expire', 'expired', 'failed') then
      update public.transactions
         set status = 'pending'
       where id = v_transaction.id
         and paid_at is null;
      update public.payment_transactions
         set status = 'pending',
             updated_at = now()
       where merchant_order_id = btrim(p_invoice_number)
         and status in ('expired', 'failed');
      -- Reservasi promo yang sempat dibebaskan dikembalikan
      -- supaya trigger menandainya used saat lunas.
      update public.promo_redemptions
         set status = 'reserved'
       where invoice_number = btrim(p_invoice_number)
         and status = 'cancelled';
      v_dibuka_kembali := true;
    elsif lower(coalesce(v_transaction.status, '')) <> 'pending' then
      raise exception 'Transaction status cannot be reconciled: %', v_transaction.status;
    end if;

    v_result := public.process_duitku_callback(
      btrim(p_invoice_number),
      p_reference,
      p_amount,
      p_payment_method,
      '00',
      p_reference,
      coalesce(p_raw_response, '{}'::jsonb)
    );
  end if;

  insert into public.admin_audit_log (actor_id, actor_email, action, target, detail)
  values (
    p_actor_id,
    p_actor_email,
    'rekonsiliasi_pembayaran',
    btrim(p_invoice_number),
    jsonb_build_object(
      'duitku_status', 'lunas',
      'amount', p_amount,
      'reference', p_reference,
      'dibuka_kembali', v_dibuka_kembali,
      'already_processed', coalesce((v_result ->> 'already_processed')::boolean, false)
    )
  );

  return v_result || jsonb_build_object('reconciled', true, 'dibuka_kembali', v_dibuka_kembali);
end;
$$;

revoke all on function public.admin_reconcile_duitku_payment(text, text, numeric, text, jsonb, uuid, text) from public;
revoke all on function public.admin_reconcile_duitku_payment(text, text, numeric, text, jsonb, uuid, text) from anon, authenticated;
grant execute on function public.admin_reconcile_duitku_payment(text, text, numeric, text, jsonb, uuid, text) to service_role;
