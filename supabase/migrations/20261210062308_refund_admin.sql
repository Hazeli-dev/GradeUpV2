-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/refund-admin/refund-admin.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Pencatatan refund oleh admin (uang dikembalikan manual oleh
-- pemilik lewat Duitku/bank; fungsi ini hanya mencatat,
-- mengubah status, menyesuaikan Premium, dan audit log).
-- Hemat database: 4 kolom pada transactions, tanpa tabel baru.

alter table public.transactions
  add column if not exists refund_amount numeric,
  add column if not exists refund_reason text,
  add column if not exists refunded_at timestamptz,
  add column if not exists refunded_by uuid;

create or replace function public.admin_record_refund(
  p_payment_transaction_id uuid,
  p_amount numeric,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pt public.payment_transactions%rowtype;
  v_tx public.transactions%rowtype;
  v_profile public.profiles%rowtype;
  v_reason text := trim(coalesce(p_reason, ''));
  v_paid_amount numeric;
  v_full boolean;
  v_duration integer;
  v_floor timestamptz;
  v_candidate timestamptz;
  v_new_until timestamptz;
  v_other record;
  v_actor_email text;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang dapat mencatat refund.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Jumlah refund harus lebih dari nol.';
  end if;
  if length(v_reason) < 3 then
    raise exception 'Alasan refund wajib diisi.';
  end if;

  select * into v_pt
    from public.payment_transactions
   where id = p_payment_transaction_id
   for update;
  if not found then
    raise exception 'Transaksi tidak ditemukan.';
  end if;
  if lower(trim(coalesce(v_pt.status, ''))) not in
     ('success', 'paid', 'settlement', 'completed', 'berhasil') then
    raise exception 'Hanya transaksi lunas yang dapat di-refund.';
  end if;

  select * into v_tx
    from public.transactions
   where invoice_number = v_pt.merchant_order_id
   for update;
  if not found then
    raise exception 'Transaksi terkait tidak ditemukan.';
  end if;
  if v_tx.refunded_at is not null then
    raise exception 'Transaksi ini sudah tercatat refund.';
  end if;

  v_paid_amount := coalesce(v_tx.amount, v_pt.amount, 0);
  if p_amount > v_paid_amount then
    raise exception 'Jumlah refund melebihi jumlah yang dibayar.';
  end if;
  v_full := p_amount >= v_paid_amount;

  update public.transactions
     set status = case when v_full then 'refund' else 'partial_refund' end,
         refund_amount = p_amount,
         refund_reason = v_reason,
         refunded_at = now(),
         refunded_by = auth.uid()
   where id = v_tx.id;

  update public.payment_transactions
     set status = case when v_full then 'refund' else 'partial_refund' end,
         updated_at = now()
   where id = v_pt.id;

  -- Premium hanya disesuaikan pada refund PENUH. Refund
  -- sebagian tidak mengubah Premium (siswa tetap memakai
  -- paketnya; selisih uang adalah urusan manual pemilik).
  v_new_until := null;
  if v_full and v_tx.user_id is not null then
    select * into v_profile
      from public.profiles
     where id = v_tx.user_id
     for update;

    if found and v_profile.premium_until is not null
       and v_profile.premium_until > now() then
      v_duration := coalesce(
        v_tx.duration_months,
        (select pp.duration_months from public.premium_plans pp
          where pp.id = v_tx.plan_id),
        0
      );

      -- Lantai hak yang pasti bukan dari transaksi ini:
      -- (a) promo 100 pendaftar pertama, (b) pembelian lunas
      -- lain yang belum di-refund, disimulasikan menumpuk
      -- kronologis seperti aktivasi aslinya
      -- (greatest(premium_until, paid_at) + durasi).
      select c.premium_until into v_floor
        from public.first100_promo_claims c
       where c.user_id = v_tx.user_id;

      for v_other in
        select t.paid_at,
               coalesce(t.duration_months, pp.duration_months, 0) as months
          from public.transactions t
          left join public.premium_plans pp on pp.id = t.plan_id
         where t.user_id = v_tx.user_id
           and t.id <> v_tx.id
           and t.refunded_at is null
           and t.paid_at is not null
           and lower(trim(coalesce(t.status, ''))) in
               ('success', 'paid', 'settlement', 'capture', 'completed', 'berhasil')
         order by t.paid_at
      loop
        v_floor := greatest(coalesce(v_floor, v_other.paid_at), v_other.paid_at)
                   + make_interval(months => v_other.months);
      end loop;

      -- Cabut tepat durasi paket transaksi ini dari ujung
      -- premium_until, tetapi jangan pernah turun di bawah
      -- lantai hak lain di atas. Premium manual/promo yang
      -- tidak tercatat sebagai transaksi ikut terlindungi
      -- sejauh pengurangan durasi ini tidak menyentuhnya
      -- bila masa berlakunya sesudah ujung paket ini.
      v_candidate := v_profile.premium_until
                     - make_interval(months => v_duration);
      v_new_until := greatest(
        coalesce(v_floor, '-infinity'::timestamptz),
        least(v_candidate, v_profile.premium_until)
      );
      if v_new_until = '-infinity'::timestamptz then
        v_new_until := null;
      end if;

      update public.profiles
         set premium_until = v_new_until,
             is_premium = coalesce(v_new_until > now(), false),
             plan = case
                      when coalesce(v_new_until > now(), false)
                      then 'Premium' else 'Gratis' end
       where id = v_tx.user_id;
    end if;
  end if;

  select p.email into v_actor_email
    from public.profiles p where p.id = auth.uid();

  insert into public.admin_audit_log
    (actor_id, actor_email, action, target, detail)
  values (
    auth.uid(),
    v_actor_email,
    'refund_transaksi',
    coalesce(v_pt.merchant_order_id, v_pt.id::text),
    jsonb_build_object(
      'payment_transaction_id', v_pt.id,
      'transaction_id', v_tx.id,
      'user_id', v_tx.user_id,
      'paid_amount', v_paid_amount,
      'refund_amount', p_amount,
      'full_refund', v_full,
      'reason', v_reason,
      'premium_until_after', v_new_until,
      'note', 'Pencatatan saja; pengembalian uang manual oleh pemilik.'
    )
  );

  return jsonb_build_object(
    'ok', true,
    'full_refund', v_full,
    'refund_amount', p_amount,
    'premium_until_after', v_new_until
  );
end;
$$;

revoke all on function public.admin_record_refund(uuid, numeric, text)
  from public, anon;
grant execute on function public.admin_record_refund(uuid, numeric, text)
  to authenticated;

-- Riwayat pembayaran siswa: sertakan info refund agar status
-- Refund/Refund Sebagian + jumlahnya tampil di sisi siswa.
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
               'refund_amount', t.refund_amount,
               'refund_reason', t.refund_reason,
               'refunded_at', t.refunded_at,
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

revoke all on function public.get_my_payment_history(integer, integer)
  from public, anon;
grant execute on function public.get_my_payment_history(integer, integer)
  to authenticated;
