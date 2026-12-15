-- Video Penjelasan per bagian materi: simpan hanya ID video YouTube
-- (11 karakter), bukan URL/embed penuh, agar hemat database.
-- Video berstatus Unlisted; ID hanya terbaca siswa yang berhak lewat
-- RLS lesson_sections yang sudah ada (gradeup_sections_student_read:
-- bagian terbit + kursus gratis atau Premium aktif) dan admin.
-- NULL = tidak ada video, blok video tidak tampil.
-- Sudah diterapkan langsung ke database 15 Des 2026 sebelum frontend
-- naik, termasuk pengisian pilot Pecahan Sederhana (bagian pertama
-- "Mengenal Pecahan Sederhana: Setengah, Sepertiga, Seperempat
-- (Kelas 3)", section bc21c4b2-c4a9-4f0a-b39a-b8c89fd74c7b).

BEGIN;

ALTER TABLE public.lesson_sections
  ADD COLUMN IF NOT EXISTS youtube_video_id text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lesson_sections_youtube_video_id_format'
      AND conrelid = 'public.lesson_sections'::regclass
  ) THEN
    ALTER TABLE public.lesson_sections
      ADD CONSTRAINT lesson_sections_youtube_video_id_format
      CHECK (
        youtube_video_id IS NULL
        OR youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'
      );
  END IF;
END $$;

COMMENT ON COLUMN public.lesson_sections.youtube_video_id IS
  'ID video YouTube (11 karakter) untuk Video Penjelasan di atas materi bagian ini; NULL = tidak ada video. Video Unlisted, hanya dirender untuk siswa berhak lewat RLS lesson_sections.';

UPDATE public.lesson_sections
SET youtube_video_id = '_L4FKHNuxug', updated_at = now()
WHERE id = 'bc21c4b2-c4a9-4f0a-b39a-b8c89fd74c7b'
  AND lesson_id = '337d5c1b-005b-43b0-9c58-d94abf4aa20a';

COMMIT;
