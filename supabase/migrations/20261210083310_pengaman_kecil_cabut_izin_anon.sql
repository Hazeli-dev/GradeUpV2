-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/pengaman-kecil/cabut-izin-anon.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Cabut izin anon yang berlebihan (sisa audit 2026-12-09).
-- Disiapkan 2026-12-10, BELUM diterapkan — pimpinan menerapkan setelah meninjau.
--
-- Temuan saat disiapkan (izin tabel public dari katalog pg_class/pg_roles):
-- anon memegang INSERT/UPDATE/DELETE di 19 tabel (audit menyebut 17;
-- hitungan ulang 2026-12-10 menemukan 19). Semua tertahan RLS: tidak ada
-- satu pun kebijakan RLS yang memberi anon hak tulis, dan kebijakan baca
-- anon hanya ada di 9 tabel katalog/publik. Jadi pencabutan ini tidak
-- mengubah perilaku aplikasi; ia menutup pintu bila suatu hari ada
-- kebijakan RLS yang keliru dibuat.
--
-- DIPERTAHANKAN untuk anon (SELECT saja, dibatasi RLS):
--   badges, categories, course_lessons, course_modules, courses,
--   exam_packages, premium_plans, promo_campaigns, system_settings
--   (system_settings hanya baris maintenance_notice + platform_contact).
-- Promo 100 pendaftar, verifikasi sertifikat, dan laporan orang tua
-- berjalan lewat RPC SECURITY DEFINER, bukan izin tabel anon.
--
-- DICABUT dari anon:
-- 1) INSERT/UPDATE/DELETE di 19 tabel: pengunjung tidak pernah menulis
--    langsung ke tabel mana pun; siswa login menulis sebagai authenticated.
-- 2) SELECT di 15 tabel tanpa kebijakan baca anon (sudah ditolak RLS,
--    izinnya saja yang berlebih): data siswa/chat/pengumuman bukan untuk
--    pengunjung.

begin;

-- 1) Cabut tulis anon di 19 tabel.
revoke insert, update, delete on table
  public.announcement_reads,
  public.announcements,
  public.chat_conversations,
  public.chat_faqs,
  public.chat_messages,
  public.course_lessons,
  public.course_modules,
  public.exam_result_archive,
  public.learning_activities,
  public.lesson_assessment_questions,
  public.lesson_assessments,
  public.lesson_progress,
  public.lesson_sections,
  public.premium_plans,
  public.student_bookmarks,
  public.student_favorite_courses,
  public.student_learning_schedules,
  public.system_settings,
  public.user_settings
from anon;

-- 2) Cabut baca anon di tabel tanpa kebijakan baca anon.
revoke select on table
  public.announcement_reads,
  public.announcements,
  public.chat_conversations,
  public.chat_faqs,
  public.chat_messages,
  public.exam_result_archive,
  public.learning_activities,
  public.lesson_assessment_questions,
  public.lesson_assessments,
  public.lesson_progress,
  public.lesson_sections,
  public.student_bookmarks,
  public.student_favorite_courses,
  public.student_learning_schedules,
  public.user_settings
from anon;

-- 3) Bonus kecil authenticated: izin tulis tanpa kebijakan RLS sama sekali
--    (sudah mustahil dipakai lewat API; admin/siswa tidak kehilangan apa pun,
--    RPC SECURITY DEFINER berjalan sebagai pemilik tabel).
revoke update, delete on table public.announcement_reads from authenticated;
revoke delete on table public.learning_activities from authenticated;
revoke insert, update, delete on table public.exam_result_archive from authenticated;
revoke delete on table public.parent_report_links from authenticated;

commit;

-- OPSIONAL (tidak dijalankan): cegah tabel baru otomatis mendapat izin
-- anon/authenticated penuh dari default privileges Supabase. Bila diaktifkan,
-- setiap tabel baru wajib diberi GRANT eksplisit di SQL pembuatannya.
-- alter default privileges in schema public revoke all on tables from anon;
-- alter default privileges in schema public revoke all on tables from authenticated;
