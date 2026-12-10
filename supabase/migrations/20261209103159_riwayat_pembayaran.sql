-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/riwayat-pembayaran/riwayat-pembayaran.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Riwayat pembayaran siswa + email bukti bayar (idempoten).
-- Diterapkan pimpinan via stdin sb_exec. Tidak mengubah logika
-- verifikasi signature / aktivasi Premium.

-- Penanda email bukti bayar pada transaksi.
alter table public.transactions
  add column if not exists receipt_sent_at timestamptz,
  add column if not exists receipt_claimed_at timestamptz,
  add column if not exists receipt_send_count integer not null default 0,
  add column if not exists receipt_last_attempt_at timestamptz;

-- =====================================================
-- Riwayat pembayaran milik sendiri (own-only)
-- =====================================================
create or replace function public.get_my_payment_history(
  p_limit integer default 10,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total bigint;
  v_items jsonb;
  v_name text;
  v_email text;
  v_premium_until timestamptz;
begin
  if v_uid is null then
    raise exception 'Sesi login tidak valid.';
  end if;

  select coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.name), ''), 'Siswa GradeUp'),
         p.email,
         p.premium_until
    into v_name, v_email, v_premium_until
    from public.profiles p
   where p.id = v_uid;

  select count(*) into v_total
    from public.transactions t
   where t.user_id = v_uid;

  select coalesce(jsonb_agg(item order by item_created_at desc), '[]'::jsonb)
    into v_items
    from (
      select t.created_at as item_created_at,
             jsonb_build_object(
               'invoice_number', t.invoice_number,
               'plan_name', coalesce(t.plan_name, 'Premium'),
               'amount', t.amount,
               'gross_amount', t.gross_amount,
               'discount_amount', t.discount_amount,
               'status', t.status,
               'payment_method', t.payment_method,
               'payment_provider', t.payment_provider,
               'paid_at', t.paid_at,
               'created_at', t.created_at,
               'receipt_sent_at', t.receipt_sent_at,
               -- Tautan lanjut bayar hanya untuk pending Duitku yang
               -- masih dalam masa berlaku invoice (60 menit).
               'payment_url', case
                 when t.status = 'pending'
                  and t.payment_provider = 'duitku'
                  and pt.payment_url is not null
                  and pt.created_at > now() - interval '60 minutes'
                 then pt.payment_url
                 else null
               end
             ) as item
        from public.transactions t
        left join public.payment_transactions pt
          on pt.merchant_order_id = t.invoice_number
         and pt.user_id = t.user_id
       where t.user_id = v_uid
       order by t.created_at desc
       limit v_limit offset v_offset
    ) rows;

  return jsonb_build_object(
    'total', v_total,
    'items', v_items,
    'student_name', v_name,
    'student_email', v_email,
    'premium_until', v_premium_until
  );
end;
$$;

revoke all on function public.get_my_payment_history(integer, integer) from public, anon;
grant execute on function public.get_my_payment_history(integer, integer) to authenticated;

-- =====================================================
-- Klaim pengiriman email bukti bayar (service_role saja)
-- Idempoten: otomatis hanya sekali berhasil; kirim ulang
-- (p_force) dibatasi maks 5 kali total dan jeda 10 menit.
-- Lease receipt_claimed_at mencegah dua callback bersamaan
-- mengirim dua kali.
-- =====================================================
create or replace function public.claim_payment_receipt(
  p_invoice_number text,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions%rowtype;
  v_name text;
  v_email text;
  v_premium_until timestamptz;
begin
  select * into v_tx
    from public.transactions
   where invoice_number = p_invoice_number
   for update;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'not_found');
  end if;

  if v_tx.status <> 'settlement' or v_tx.paid_at is null then
    return jsonb_build_object('claimed', false, 'reason', 'not_paid');
  end if;

  if v_tx.receipt_claimed_at is not null
     and v_tx.receipt_claimed_at > now() - interval '5 minutes' then
    return jsonb_build_object('claimed', false, 'reason', 'in_progress');
  end if;

  if not coalesce(p_force, false) and v_tx.receipt_sent_at is not null then
    return jsonb_build_object('claimed', false, 'reason', 'already_sent');
  end if;

  if coalesce(p_force, false) then
    if v_tx.receipt_send_count >= 5 then
      return jsonb_build_object('claimed', false, 'reason', 'limit_reached');
    end if;
    if v_tx.receipt_last_attempt_at is not null
       and v_tx.receipt_last_attempt_at > now() - interval '10 minutes' then
      return jsonb_build_object('claimed', false, 'reason', 'too_soon');
    end if;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.name), ''), 'Siswa GradeUp'),
         p.email,
         p.premium_until
    into v_name, v_email, v_premium_until
    from public.profiles p
   where p.id = v_tx.user_id;

  if v_email is null or position('@' in v_email) = 0 then
    return jsonb_build_object('claimed', false, 'reason', 'no_email');
  end if;

  update public.transactions
     set receipt_claimed_at = now(),
         receipt_last_attempt_at = now(),
         receipt_send_count = receipt_send_count + 1
   where id = v_tx.id;

  return jsonb_build_object(
    'claimed', true,
    'invoice_number', v_tx.invoice_number,
    'student_name', v_name,
    'student_email', v_email,
    'plan_name', coalesce(v_tx.plan_name, 'Premium'),
    'amount', v_tx.amount,
    'gross_amount', v_tx.gross_amount,
    'discount_amount', v_tx.discount_amount,
    'payment_method', v_tx.payment_method,
    'paid_at', v_tx.paid_at,
    'premium_until', v_premium_until
  );
end;
$$;

revoke all on function public.claim_payment_receipt(text, boolean) from public, anon, authenticated;
grant execute on function public.claim_payment_receipt(text, boolean) to service_role;

-- Tandai bukti berhasil terkirim / lepaskan lease bila gagal.
create or replace function public.finish_payment_receipt(
  p_invoice_number text,
  p_sent boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.transactions
     set receipt_claimed_at = null,
         receipt_sent_at = case when p_sent then now() else receipt_sent_at end
   where invoice_number = p_invoice_number;
end;
$$;

revoke all on function public.finish_payment_receipt(text, boolean) from public, anon, authenticated;
grant execute on function public.finish_payment_receipt(text, boolean) to service_role;
