-- ============================================================
-- Pengumuman terjadwal: berakhir tampil (expires_at)
-- Diterapkan ke production 2026-12-15 (WIB) oleh Divisi Website
-- GradeUp SEBELUM frontend yang memakai kolom ini di-deploy.
--
-- Model jendela tampil public.announcements:
--   published_at = mulai tampil (sudah ada; NULL = langsung tampil
--                  bila status = 'Published')
--   expires_at   = berakhir tampil (baru; NULL = tanpa batas akhir,
--                  pengumuman lama tetap tampil seperti sebelumnya)
-- Siswa hanya bisa membaca pengumuman Published yang jendelanya
-- sedang berjalan DAN target jenjang/kelasnya cocok (RLS).
-- Waktu disimpan timestamptz; admin mengisi tanggal/jam
-- Asia/Jakarta (WIB) di UI, insert SQL memakai offset +07.
-- ============================================================

begin;

alter table public.announcements
  add column if not exists expires_at timestamptz;

comment on column public.announcements.published_at is
  'Mulai tampil pengumuman. NULL + status Published = langsung tampil. Diisi admin dalam Asia/Jakarta (WIB), disimpan timestamptz.';
comment on column public.announcements.expires_at is
  'Berakhir tampil pengumuman. NULL = tanpa batas akhir (pengumuman lama tetap tampil). Diisi admin dalam Asia/Jakarta (WIB), disimpan timestamptz.';

-- Berakhir harus sesudah mulai (bila keduanya diisi).
alter table public.announcements
  drop constraint if exists announcements_expires_after_published_check;
alter table public.announcements
  add constraint announcements_expires_after_published_check
  check (
    expires_at is null
    or published_at is null
    or expires_at > published_at
  );

-- RLS siswa: hanya dalam jendela tampil.
-- Kebijakan admin ("Admins manage announcements") tidak diubah.
drop policy if exists "Students view published announcements"
  on public.announcements;
create policy "Students view published announcements"
  on public.announcements
  for select
  to authenticated
  using (
    status = 'Published'
    and (published_at is null or published_at <= now())
    and (expires_at is null or expires_at > now())
    and public.announcement_target_matches(
      target_education_level,
      target_grade
    )
  );

commit;
