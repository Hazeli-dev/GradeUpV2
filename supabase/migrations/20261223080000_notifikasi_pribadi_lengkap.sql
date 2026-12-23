-- Lengkapi notifikasi pribadi otomatis: pembayaran, Premium mau
-- habis, dan balasan Chat Siswa. Referral, hadiah, bonus buku, dan
-- Premium gratis sudah ada di 20261223071500_notifikasi_pribadi.
-- Semua dedupe per kejadian; kegagalan notifikasi tidak
-- menggagalkan kejadian utama (create_personal_notification).

-- 1) Pembayaran: transaksi Duitku berubah status.
create or replace function public.notify_personal_on_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount text;
begin
  if new.user_id is null then
    return new;
  end if;
  v_amount := 'Rp' || pg_catalog.to_char(
    coalesce(new.gross_amount, new.amount, 0), 'FM999G999G999');

  if new.status = 'settlement'
     and (tg_op = 'INSERT' or old.status is distinct from 'settlement') then
    perform public.create_personal_notification(
      new.user_id, 'pembayaran_diterima', 'Pembayaran diterima',
      'Pembayaran ' || v_amount || ' untuk '
        || coalesce(nullif(new.plan_name, ''), 'Premium GradeUp')
        || ' sudah diterima. Premium kamu sudah aktif. '
        || 'Terima kasih sudah belajar di GradeUp!',
      '/dashboard/settings', 'transaksi:' || new.id || ':settlement');
  elsif new.status in ('expire', 'failed', 'deny', 'cancel')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.create_personal_notification(
      new.user_id, 'pembayaran_belum_berhasil',
      'Pembayaran belum berhasil',
      'Pembayaran ' || v_amount || ' untuk '
        || coalesce(nullif(new.plan_name, ''), 'Premium GradeUp')
        || ' belum berhasil'
        || case when new.status = 'expire'
             then ' karena melewati batas waktu pembayaran' else '' end
        || '. Kamu bisa mencoba lagi dari halaman Harga.',
      '/pricing', 'transaksi:' || new.id || ':' || new.status);
  end if;

  if new.refunded_at is not null
     and (tg_op = 'INSERT' or old.refunded_at is null) then
    perform public.create_personal_notification(
      new.user_id, 'pembayaran_refund', 'Pengembalian dana diproses',
      'Pengembalian dana sebesar Rp'
        || pg_catalog.to_char(coalesce(new.refund_amount, 0),
             'FM999G999G999')
        || ' untuk transaksimu sudah dicatat. Hubungi kami lewat '
        || 'Chat Siswa bila ada pertanyaan.',
      '/dashboard/settings', 'transaksi:' || new.id || ':refund');
  end if;
  return new;
end;
$$;
revoke execute on function public.notify_personal_on_transaction()
  from public, anon, authenticated;
drop trigger if exists trg_zz_personal_notif_transaksi
  on public.transactions;
create trigger trg_zz_personal_notif_transaksi
  after insert or update of status, refunded_at on public.transactions
  for each row execute function public.notify_personal_on_transaction();

-- 2) Premium mau habis: fungsi harian, tahap sama dengan pengingat
-- email (claim_due_premium_reminders): masa coba 7 hari mulai H-3,
-- lainnya H-7/H-3/H-1/hari berakhir. Tanpa batas 30/jalan karena
-- notifikasi in-app tidak memakai kuota email.
create or replace function public.create_due_premium_personal_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Jakarta')::date;
  v_created integer := 0;
  r record;
begin
  for r in
    select p.id, p.premium_until,
      ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
        as sisa,
      case
        when ((p.premium_until at time zone 'Asia/Jakarta')::date
              - v_today) <= 0 then 'expired'
        when ((p.premium_until at time zone 'Asia/Jakarta')::date
              - v_today) = 1 then 'h1'
        when ((p.premium_until at time zone 'Asia/Jakarta')::date
              - v_today) <= 3 then 'h3'
        else 'h7'
      end as stage
    from public.profiles p
    where p.role = 'student' and p.plan = 'Premium'
      and p.is_premium is true and p.premium_until is not null
      and ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
            between 0 and 7
      and not (
        ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) > 3
        and public.is_phase2_signup_trial(p.id, p.premium_until))
  loop
    if public.create_personal_notification(
      r.id, 'premium_mau_habis',
      case r.stage
        when 'expired' then 'Premium kamu berakhir hari ini'
        when 'h1' then 'Premium kamu berakhir besok'
        else 'Premium kamu akan segera berakhir'
      end,
      'Premium kamu aktif sampai '
        || public.format_tanggal_id(r.premium_until)
        || '. Perpanjang dari halaman Harga agar tetap bisa membuka '
        || 'semua materi dan paket ujian Premium.',
      '/pricing',
      'premium-habis:' || r.premium_until::date || ':' || r.stage
    ) is not null then
      v_created := v_created + 1;
    end if;
  end loop;
  return v_created;
end;
$$;
revoke execute on function
  public.create_due_premium_personal_notifications()
  from public, anon, authenticated;
grant execute on function
  public.create_due_premium_personal_notifications() to service_role;

-- Harian 09.05 WIB (02.05 UTC), sesudah pengingat Premium 09.00.
do $$
begin
  if exists (select 1 from pg_catalog.pg_extension
             where extname = 'pg_cron') then
    perform cron.schedule(
      'gradeup-notifikasi-premium-habis', '5 2 * * *',
      $cron$select public.create_due_premium_personal_notifications()$cron$);
  end if;
end;
$$;

-- 3) Balasan admin di Chat Siswa.
create or replace function public.notify_personal_on_chat_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  if new.sender_type <> 'admin' or new.deleted_at is not null then
    return new;
  end if;
  select c.student_id into v_student
    from public.chat_conversations c where c.id = new.conversation_id;
  if v_student is not null and v_student <> new.sender_id then
    perform public.create_personal_notification(
      v_student, 'balasan_chat', 'Ada balasan untuk pertanyaanmu',
      'Admin GradeUp sudah membalas pertanyaanmu di Chat Siswa. '
        || 'Buka Chat Siswa untuk membaca balasannya.',
      '/dashboard', 'chat-reply:' || new.id);
  end if;
  return new;
end;
$$;
revoke execute on function public.notify_personal_on_chat_reply()
  from public, anon, authenticated;
drop trigger if exists trg_zz_personal_notif_chat_reply
  on public.chat_messages;
create trigger trg_zz_personal_notif_chat_reply
  after insert on public.chat_messages
  for each row execute function public.notify_personal_on_chat_reply();
