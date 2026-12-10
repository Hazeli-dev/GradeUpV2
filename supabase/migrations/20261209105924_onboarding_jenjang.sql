-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/onboarding-jenjang/onboarding-jenjang.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Onboarding lengkapi jenjang/kelas GradeUp.
-- Hak update kolom education_level + grade untuk authenticated
-- SUDAH ada (terverifikasi dari attacl profiles), RLS update
-- own-or-admin juga sudah ada — tidak perlu grant baru.
-- SQL ini hanya menambah validasi kombinasi di server agar
-- jenjang/kelas tidak valid tidak bisa masuk lewat API mana pun.
-- Nilai yang diizinkan mengikuti Pengaturan profil:
-- SD 1-6, SMP 7-9, SMA 10-12, SMK 10-12, Kedinasan/Umum tanpa
-- kelas, atau keduanya kosong (belum dilengkapi).

alter table public.profiles
  drop constraint if exists profiles_education_level_grade_check;

alter table public.profiles
  add constraint profiles_education_level_grade_check
  check (
    (education_level is null and grade is null)
    or (education_level = 'SD' and grade between 1 and 6)
    or (education_level = 'SMP' and grade between 7 and 9)
    or (education_level = 'SMA' and grade between 10 and 12)
    or (education_level = 'SMK' and grade between 10 and 12)
    or (education_level in ('Kedinasan', 'Umum') and grade is null)
  );
