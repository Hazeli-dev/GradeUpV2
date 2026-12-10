-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/push-notifikasi/push-notifikasi.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Notifikasi push web GradeUp. Terapkan SEBELUM merge frontend.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push own select" on public.push_subscriptions;
drop policy if exists "push own insert" on public.push_subscriptions;
drop policy if exists "push own update" on public.push_subscriptions;
drop policy if exists "push own delete" on public.push_subscriptions;
create policy "push own select" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "push own insert" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy "push own update" on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "push own delete" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Maks 5 perangkat per siswa: langganan tertua dibuang saat yang ke-6 masuk.
create or replace function public.trim_push_subscriptions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions
  where user_id = new.user_id and id not in (
    select id from public.push_subscriptions where user_id = new.user_id
    order by last_seen_at desc limit 5);
  return new;
end $$;
drop trigger if exists trg_trim_push on public.push_subscriptions;
create trigger trg_trim_push after insert on public.push_subscriptions
  for each row execute function public.trim_push_subscriptions();

-- Kunci publik VAPID (bukan rahasia) dibaca frontend lewat RPC.
create or replace function public.get_vapid_public_key()
returns text language sql security definer set search_path = '' stable as $$
  select value #>> '{}' from public.system_settings where key = 'vapid_public_key';
$$;
revoke all on function public.get_vapid_public_key() from public;
grant execute on function public.get_vapid_public_key() to anon, authenticated;
