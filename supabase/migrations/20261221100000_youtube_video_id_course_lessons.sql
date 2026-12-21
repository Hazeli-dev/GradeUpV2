-- Video Penjelasan level pelajaran: simpan hanya ID video YouTube
-- (11 karakter) di course_lessons, untuk pelajaran tanpa
-- lesson_sections (mis. TKA Matematika SD) tanpa membuat bagian
-- salinan. Video berstatus Unlisted; ID hanya terbaca siswa yang
-- berhak lewat RLS course_lessons yang sudah ada
-- (gradeup_lessons_student_read: pelajaran terbit + kursus gratis
-- atau Premium aktif) dan admin. Kolom ini sengaja TIDAK diberikan
-- ke anon (grant kolom di bawah) agar ID video kursus gratis pun
-- tidak terbaca tanpa login, setara lesson_sections yang hanya
-- authenticated. NULL = tidak ada video, blok video tidak tampil.
-- Diterapkan langsung ke database 21 Des 2026 sebelum frontend
-- naik, termasuk pengisian 6 video TKA Matematika SD T01-T06.

BEGIN;

ALTER TABLE public.course_lessons
  ADD COLUMN IF NOT EXISTS youtube_video_id text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'course_lessons_youtube_video_id_format'
      AND conrelid = 'public.course_lessons'::regclass
  ) THEN
    ALTER TABLE public.course_lessons
      ADD CONSTRAINT course_lessons_youtube_video_id_format
      CHECK (
        youtube_video_id IS NULL
        OR youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'
      );
  END IF;
END $$;

COMMENT ON COLUMN public.course_lessons.youtube_video_id IS
  'ID video YouTube (11 karakter) untuk Video Penjelasan di atas materi pelajaran ini; NULL = tidak ada video. Video Unlisted, hanya dirender untuk siswa berhak lewat RLS course_lessons; anon tidak diberi kolom ini.';

-- Anon tetap boleh membaca kolom pelajaran lama untuk katalog
-- publik, tetapi tidak kolom youtube_video_id.
REVOKE SELECT ON public.course_lessons FROM anon;
GRANT SELECT (
  id, module_id, title, description, content_json, video_url,
  attachment_url, xp_reward, estimated_minutes, sort_order,
  is_published, created_at, updated_at
) ON public.course_lessons TO anon;

-- 6 video TKA Matematika SD (T01-T06), pelajaran terbit kursus
-- Persiapan TKA Matematika SD/MI Kelas 6.
UPDATE public.course_lessons SET youtube_video_id = 'BVTWLjrSKV0', updated_at = now()
WHERE id = '61f99b2a-677e-51a9-88ab-c97e4b2a1d94';
UPDATE public.course_lessons SET youtube_video_id = 'YIetVfnsrGw', updated_at = now()
WHERE id = '7e139f13-7cbc-5df3-a3fc-fbf99e4d910d';
UPDATE public.course_lessons SET youtube_video_id = 'aCUYqhP-qls', updated_at = now()
WHERE id = '7d709731-da1e-57ac-838a-7962c23bd682';
UPDATE public.course_lessons SET youtube_video_id = 'GI95fFZhaEo', updated_at = now()
WHERE id = 'dbaba022-8ce0-5421-8a84-1ee30d6a1708';
UPDATE public.course_lessons SET youtube_video_id = 'qLnXVE9_S_4', updated_at = now()
WHERE id = 'a8a45585-92c5-5ded-a971-4e237cdc1ca8';
UPDATE public.course_lessons SET youtube_video_id = 'PXxidHOJFyE', updated_at = now()
WHERE id = '3df2df17-979b-5635-9041-531b2b4c8771';

COMMIT;
