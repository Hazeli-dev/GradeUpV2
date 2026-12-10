-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/admin-kelompok-3/admin-kelompok-3.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Admin Kelompok 3 — GradeUp
-- 1. Target pengumuman per jenjang/kelas + statistik dibaca
-- 2. Chat Realtime (publikasi supabase_realtime)
-- Referral admin dan topbar admin tidak butuh SQL:
-- referral dibaca lewat RLS admin yang sudah ada
-- (admin_manage_referral_codes/referrals/rewards),
-- topbar membaca profil admin yang sedang login.
--
-- Nilai jenjang/kelas mengikuti profil siswa yang nyata
-- (src/pages/student/settings-page.tsx):
--   SD  kelas 1-6, SMP kelas 7-9,
--   SMA kelas 10-12, SMK kelas 10-12.
-- Kolom target NULL = untuk semua siswa (pengumuman lama
-- tetap tampil ke semua). Kelas hanya boleh diisi bila
-- jenjang dipilih, karena kelas 10-12 ada di SMA dan SMK.
--
-- Idempoten: aman dijalankan ulang.
-- ============================================================

-- 1. Kolom target pengumuman --------------------------------
alter table public.announcements
  add column if not exists target_education_level text,
  add column if not exists target_grade integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'announcements_target_level_check'
      and conrelid = 'public.announcements'::regclass
  ) then
    alter table public.announcements
      add constraint announcements_target_level_check
      check (
        target_education_level is null
        or target_education_level in ('SD', 'SMP', 'SMA', 'SMK')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'announcements_target_grade_check'
      and conrelid = 'public.announcements'::regclass
  ) then
    alter table public.announcements
      add constraint announcements_target_grade_check
      check (
        target_grade is null
        or (
          target_education_level is not null
          and (
            (target_education_level = 'SD'  and target_grade between 1 and 6)
            or (target_education_level = 'SMP' and target_grade between 7 and 9)
            or (target_education_level in ('SMA', 'SMK')
                and target_grade between 10 and 12)
          )
        )
      );
  end if;
end;
$$;

-- 2. Pencocokan target dengan profil pengguna login ---------
-- SECURITY DEFINER supaya policy tidak bergantung pada RLS
-- profiles. Siswa yang jenjang/kelasnya belum diisi hanya
-- menerima pengumuman tanpa target.
create or replace function public.announcement_target_matches(
  p_target_education_level text,
  p_target_grade integer
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_target_education_level is null
    and p_target_grade is null
    or exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and (
          p_target_education_level is null
          or p.education_level = p_target_education_level
        )
        and (
          p_target_grade is null
          or p.grade = p_target_grade
        )
    );
$$;

revoke all on function public.announcement_target_matches(text, integer)
  from public, anon;
grant execute on function public.announcement_target_matches(text, integer)
  to authenticated;

-- 3. RLS pengumuman: siswa hanya melihat sasarannya ---------
-- Policy lama hanya memeriksa Published + waktu terbit,
-- sehingga pengumuman ber-target bisa dibaca siswa lain
-- lewat API langsung. Policy admin ("Admins manage
-- announcements", ALL) tidak disentuh.
drop policy if exists "Students view published announcements"
  on public.announcements;

create policy "Students view published announcements"
  on public.announcements
  for select
  to authenticated
  using (
    status = 'Published'
    and published_at is not null
    and published_at <= now()
    and public.announcement_target_matches(
      target_education_level,
      target_grade
    )
  );

-- Status baca juga hanya boleh untuk pengumuman yang memang
-- menjadi sasaran siswa tersebut.
drop policy if exists "Users insert own announcement reads"
  on public.announcement_reads;

create policy "Users insert own announcement reads"
  on public.announcement_reads
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.announcements a
      where a.id = announcement_reads.announcement_id
        and a.status = 'Published'
        and a.published_at is not null
        and a.published_at <= now()
        and public.announcement_target_matches(
          a.target_education_level,
          a.target_grade
        )
    )
  );

-- 4. Statistik dibaca per pengumuman (admin saja) -----------
-- announcement_reads hanya bisa dibaca pemiliknya lewat RLS,
-- jadi hitungan untuk admin lewat RPC SECURITY DEFINER.
-- audience_count = siswa (role student) yang cocok target;
-- target kosong berarti semua siswa. Persentase dihitung
-- frontend dari dua angka ini.
create or replace function public.get_admin_announcement_read_stats()
returns table (
  announcement_id uuid,
  read_count bigint,
  audience_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_gradeup_admin(), false) then
    raise exception 'Hanya admin yang boleh melihat statistik pengumuman.';
  end if;

  return query
  select
    a.id,
    (
      select count(*)
      from public.announcement_reads r
      where r.announcement_id = a.id
    ),
    (
      select count(*)
      from public.profiles p
      where lower(coalesce(p.role, '')) = 'student'
        and (
          a.target_education_level is null
          or p.education_level = a.target_education_level
        )
        and (
          a.target_grade is null
          or p.grade = a.target_grade
        )
    )
  from public.announcements a;
end;
$$;

revoke all on function public.get_admin_announcement_read_stats()
  from public, anon;
grant execute on function public.get_admin_announcement_read_stats()
  to authenticated;

-- 5. Chat Realtime -------------------------------------------
-- Sebelumnya hanya system_settings yang masuk publikasi.
-- RLS chat_conversations/chat_messages sudah membatasi siapa
-- menerima event apa (admin semua, siswa hanya miliknya).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_conversations'
  ) then
    alter publication supabase_realtime
      add table public.chat_conversations;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime
      add table public.chat_messages;
  end if;
end;
$$;
