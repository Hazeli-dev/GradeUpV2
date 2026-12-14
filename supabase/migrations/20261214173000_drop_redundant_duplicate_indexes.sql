-- Audit index 2026-12-14 (Divisi Website): buang index non-unique yang
-- terbukti redundan secara struktural. Setiap index di bawah punya
-- index pengganti valid dengan kolom kunci yang sama persis (duplikat)
-- atau kolomnya adalah prefix dari index komposit yang dipertahankan,
-- sehingga jalur akses query yang sama tetap tersedia.
-- Statistik pg_stat_user_indexes tercatat sejak database dibuat
-- 2026-11-02 (pg_stat_statements stats_reset 2026-11-02), jadi
-- idx_scan di bawah adalah pemakaian seumur database, bukan jendela pendek.
-- Total ruang yang dibebaskan: 622.592 byte (608 KiB).
-- Laporan lengkap: workspace/gradeup/efisiensi-db/index.md

BEGIN;

-- Duplikat persis dari unique lesson_sections_order_unique (lesson_id, sort_order), 256 KiB.
DROP INDEX IF EXISTS public.idx_lesson_sections_lesson;

-- Prefix dari idx_fk_lesson_assessments_section_lesson (section_id, lesson_id), 200 KiB.
-- Index komposit itu juga tetap menjadi penopang FK (section_id, lesson_id).
DROP INDEX IF EXISTS public.idx_lesson_assessments_section;

-- Duplikat persis dari unique constraint
-- adventure_session_questions_session_id_question_order_key (session_id, question_order), 40 KiB.
DROP INDEX IF EXISTS public.idx_adventure_questions_session;

-- Prefix dari unique_announcement_read (announcement_id, user_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_announcement_reads_announcement;

-- Prefix dari lesson_assessment_answers_unique (attempt_id, question_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_assessment_answers_attempt;

-- Prefix dari unique idx_lesson_assessment_one_attempt (user_id, assessment_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_assessment_attempts_user;

-- Prefix dari lesson_progress_user_lesson_unique (user_id, lesson_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_lesson_progress_user;

-- Prefix dari lesson_section_progress_unique (user_id, section_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_section_progress_user;

-- Prefix dari unique_student_bookmark_lesson (user_id, lesson_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_student_bookmarks_user;

-- Prefix dari unique_student_favorite_course (user_id, course_id), 16 KiB.
DROP INDEX IF EXISTS public.idx_student_favorites_user;

COMMIT;
