-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-08 (WIB)
-- Sumber file asal: ~/workspace/gradeup/divisi-website.md (SQL persis tercatat di sana; diterapkan 2026-12-08 05.07 WIB, idempotent via DO block)
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- Catatan: policy baca publik maintenance_notice + system_settings masuk publikasi Realtime.
-- ============================================================

CREATE POLICY "Public can read maintenance notice" ON public.system_settings FOR SELECT TO anon, authenticated USING (key = 'maintenance_notice');
ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings;
