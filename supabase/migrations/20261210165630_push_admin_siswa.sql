-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/push-admin-siswa/push-admin-siswa.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Push admin + siswa GradeUp (10 Des 2026)
-- Urutan penerapan pimpinan:
-- 1) Salin nilai secret Edge PUSH_INTERNAL_SECRET ke Vault dengan nama
--    'push_internal_secret' (tanpa menampilkannya di chat/log).
--    Tanpa secret ini trigger chat/daftar diam saja (tidak error).
-- 2) Jalankan SQL ini (idempoten), lalu deploy send-push +
--    duitku-callback + admin-check-payment, baru merge frontend.
begin;

-- 1) Langganan terikat akun + peran -------------------------------------
alter table public.push_subscriptions
  add column if not exists role text;
update public.push_subscriptions ps
   set role = case when p.role = 'admin' then 'admin' else 'student' end
  from public.profiles p
 where p.id = ps.user_id and ps.role is null;
alter table public.push_subscriptions
  alter column role set default 'student';
do $$ begin
  alter table public.push_subscriptions
    add constraint push_subscriptions_role_check
    check (role in ('admin','student'));
exception when duplicate_object then null; end $$;

-- Klaim endpoint untuk akun yang sedang login: perangkat yang sama
-- berganti akun/peran memindahkan langganan, peran lama tidak bocor.
create or replace function public.claim_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'Belum login.'; end if;
  select case when role = 'admin' then 'admin' else 'student' end
    into v_role from public.profiles where id = auth.uid();
  if v_role is null then raise exception 'Profil tidak ditemukan.'; end if;
  delete from public.push_subscriptions
   where endpoint = p_endpoint and user_id <> auth.uid();
  insert into public.push_subscriptions
    (user_id, endpoint, p256dh, auth, user_agent, role, last_seen_at)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth,
          left(coalesce(p_user_agent,''),200), v_role, now())
  on conflict (endpoint) do update
     set p256dh = excluded.p256dh, auth = excluded.auth,
         user_agent = excluded.user_agent, role = excluded.role,
         last_seen_at = now();
  -- Maksimal 5 perangkat per akun, yang tertua dibuang.
  delete from public.push_subscriptions
   where user_id = auth.uid()
     and id not in (select id from public.push_subscriptions
                     where user_id = auth.uid()
                     order by last_seen_at desc limit 5);
end $$;
revoke all on function public.claim_push_subscription(text,text,text,text)
  from public, anon;
grant execute on function public.claim_push_subscription(text,text,text,text)
  to authenticated;

-- 2) Klaim anti-dobel kejadian ------------------------------------------
create table if not exists public.push_event_claims (
  event_key text primary key,
  claimed_at timestamptz not null default now()
);
alter table public.push_event_claims enable row level security;
revoke all on public.push_event_claims from public, anon, authenticated;

create or replace function public.claim_push_event(
  p_event_key text, p_cooldown_seconds int default 0
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_rows int;
begin
  insert into public.push_event_claims (event_key) values (p_event_key)
  on conflict (event_key) do update set claimed_at = now()
    where public.push_event_claims.claimed_at
          < now() - make_interval(secs => greatest(p_cooldown_seconds,0));
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;
revoke all on function public.claim_push_event(text,int)
  from public, anon, authenticated;

-- Transaksi: hanya sekali per invoice, hanya bila benar lunas.
create or replace function public.claim_transaction_push(p_invoice_number text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.transactions
                  where invoice_number = p_invoice_number
                    and paid_at is not null) then
    return false;
  end if;
  return public.claim_push_event('transaksi:' || p_invoice_number, 0);
end $$;
revoke all on function public.claim_transaction_push(text)
  from public, anon, authenticated;
grant execute on function public.claim_transaction_push(text) to service_role;

-- 3) Pengirim dari database (chat + pendaftaran) -------------------------
create or replace function public.notify_admins_push(
  p_title text, p_body text, p_url text, p_tag text, p_ttl int default 3600
) returns void
language plpgsql security definer set search_path = public as $$
declare v_secret text; v_admin record;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets
   where name = 'push_internal_secret' limit 1;
  if v_secret is null then return; end if; -- belum dikonfigurasi: diam
  for v_admin in select id from public.profiles where role = 'admin' loop
    perform net.http_post(
      url := 'https://vthgikakwfqtmrqoqust.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-gradeup-push-secret', v_secret),
      body := jsonb_build_object(
        'user_id', v_admin.id, 'expected_role','admin',
        'title', p_title, 'body', p_body, 'url', p_url,
        'tag', p_tag, 'ttl', p_ttl));
  end loop;
exception when others then
  return; -- push tidak boleh menggagalkan chat/pendaftaran
end $$;
revoke all on function public.notify_admins_push(text,text,text,text,int)
  from public, anon, authenticated;

-- Chat murid -> admin (cooldown 5 menit per percakapan)
create or replace function public.push_chat_to_admins()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if new.sender_type <> 'student' then return new; end if;
  if not public.claim_push_event('chat:' || new.conversation_id::text, 300) then
    return new;
  end if;
  select coalesce(nullif(full_name,''), nullif(name,''), 'Murid')
    into v_name from public.profiles where id = new.sender_id;
  perform public.notify_admins_push(
    'Chat baru dari murid 💬',
    coalesce(v_name,'Murid') || ': ' || left(new.content, 90),
    '/admin/chats',
    'chat-' || new.conversation_id::text,
    3600);
  return new;
end $$;
drop trigger if exists trg_zz_push_chat on public.chat_messages;
create trigger trg_zz_push_chat
  after insert on public.chat_messages
  for each row execute function public.push_chat_to_admins();

-- Pengguna baru daftar -> admin (sekali per profil, sesudah promo 100)
create or replace function public.push_signup_to_admins()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_promo boolean;
begin
  if new.role = 'admin' then return new; end if;
  if not public.claim_push_event('daftar:' || new.id::text, 0) then
    return new;
  end if;
  select exists (select 1 from public.first100_promo_claims
                  where user_id = new.id) into v_promo;
  perform public.notify_admins_push(
    'Pengguna baru daftar 🎉',
    coalesce(nullif(new.full_name,''), nullif(new.name,''), 'Siswa baru')
      || ' baru bergabung di GradeUp'
      || case when v_promo then ' dan mendapat Premium gratis promo 100 pertama.' else '.' end,
    '/admin/users',
    'daftar-baru',
    86400);
  return new;
end $$;
drop trigger if exists trg_zz_push_signup on public.profiles;
create trigger trg_zz_push_signup
  after insert on public.profiles
  for each row execute function public.push_signup_to_admins();

-- Retensi klaim: hemat database, hapus yang lebih dari 30 hari.
select cron.schedule('gradeup-bersihkan-klaim-push', '15 19 * * *',
  $$delete from public.push_event_claims
     where claimed_at < now() - interval '30 days'$$)
where exists (select 1 from pg_extension where extname = 'pg_cron')
  and not exists (select 1 from cron.job
                   where jobname = 'gradeup-bersihkan-klaim-push');

commit;
