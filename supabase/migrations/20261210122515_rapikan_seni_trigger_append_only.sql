-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-10 (WIB)
-- Sumber file asal: ~/workspace/gradeup/rapikan-seni/trigger-append-only.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- Catatan: file asal adalah versi uji kering berakhir rollback;; saat diterapkan ke production baris terakhir itu diganti commit; sesuai laporan-rapikan-seni.md — satu-satunya perbedaan dari file asal, isi selebihnya persis.
-- ============================================================

-- GradeUp: longgarkan guard_course_lessons() dan guard_course_modules()
-- Disetujui user 2026-12-10: izinkan INSERT modul/pelajaran baru yang
-- ditambahkan di urutan terakhir (append-only: sort_order lebih besar dari
-- semua sort_order yang sudah ada di kursus/modul tujuan) walau kursus/modul
-- sudah punya pengerjaan asesmen.
-- Tetap dilarang: DELETE struktur berpengerjaan, UPDATE yang mengubah
-- id/induk/sort_order/is_published struktur berpengerjaan, dan INSERT yang
-- menyisip di tengah (sort_order <= maksimum yang ada) pada struktur
-- berpengerjaan.
-- Berkas ini dibungkus begin; ... rollback; untuk uji kering yang aman.
-- Pimpinan menerapkan dengan mengganti rollback; terakhir menjadi commit;.
-- Idempoten: CREATE OR REPLACE FUNCTION.

begin;

CREATE OR REPLACE FUNCTION public.guard_course_lessons()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_old_module_id uuid;
    v_new_module_id uuid;
    v_assessment_id uuid;
    v_has_attempt boolean := false;
    v_max_sort_order integer;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_old_module_id := OLD.module_id;
    END IF;

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_new_module_id := NEW.module_id;
    END IF;

    -- Gunakan advisory lock yang sama dengan RPC asesmen.
    -- Kunci seluruh asesmen dalam modul terkait secara berurutan.
    FOR v_assessment_id IN
        SELECT a.id
        FROM public.lesson_assessments a
        JOIN public.course_lessons l
            ON l.id = a.lesson_id
        WHERE l.module_id IN (
            v_old_module_id,
            v_new_module_id
        )
        ORDER BY a.id
    LOOP
        PERFORM pg_advisory_xact_lock(
            hashtext('gradeup_assessment'),
            hashtext(v_assessment_id::text)
        );
    END LOOP;

    -- Periksa pengerjaan asesmen di modul terkait.
    SELECT EXISTS (
        SELECT 1
        FROM public.course_lessons l
        JOIN public.lesson_assessments a
            ON a.lesson_id = l.id
        JOIN public.lesson_assessment_attempts at
            ON at.assessment_id = a.id
        WHERE l.module_id IN (
            v_old_module_id,
            v_new_module_id
        )
    )
    INTO v_has_attempt;

    IF TG_OP = 'INSERT' THEN
        IF v_has_attempt THEN
            -- Append-only: pelajaran baru hanya boleh ditambahkan sesudah
            -- pelajaran terakhir modul tujuan, tidak menyisip di tengah.
            SELECT max(l.sort_order)
            INTO v_max_sort_order
            FROM public.course_lessons l
            WHERE l.module_id = NEW.module_id;

            IF v_max_sort_order IS NOT NULL
                AND NEW.sort_order <= v_max_sort_order
            THEN
                RAISE EXCEPTION
                    'Tidak dapat menyisipkan sesi di tengah modul yang sudah memiliki pengerjaan asesmen; sesi baru harus ditambahkan di urutan terakhir.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF v_has_attempt THEN
            RAISE EXCEPTION
                'Tidak dapat menghapus sesi dari modul yang sudah memiliki pengerjaan asesmen.';
        END IF;

        RETURN OLD;
    END IF;

    IF v_has_attempt THEN
        IF NEW.id IS DISTINCT FROM OLD.id
            OR NEW.module_id IS DISTINCT FROM OLD.module_id
            OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
            OR NEW.is_published IS DISTINCT FROM OLD.is_published
        THEN
            RAISE EXCEPTION
                'Struktur sesi tidak dapat diubah karena modul sudah memiliki pengerjaan asesmen.';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_course_modules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_old_course_id uuid;
    v_new_course_id uuid;
    v_assessment_id uuid;
    v_has_attempt boolean := false;
    v_max_sort_order integer;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_old_course_id := OLD.course_id;
    END IF;

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_new_course_id := NEW.course_id;
    END IF;

    -- Kunci seluruh asesmen pada kursus terkait.
    FOR v_assessment_id IN
        SELECT a.id
        FROM public.lesson_assessments a
        JOIN public.course_lessons l
            ON l.id = a.lesson_id
        JOIN public.course_modules m
            ON m.id = l.module_id
        WHERE m.course_id IN (
            v_old_course_id,
            v_new_course_id
        )
        ORDER BY a.id
    LOOP
        PERFORM pg_advisory_xact_lock(
            hashtext('gradeup_assessment'),
            hashtext(v_assessment_id::text)
        );
    END LOOP;

    -- Periksa apakah kursus memiliki pengerjaan asesmen.
    SELECT EXISTS (
        SELECT 1
        FROM public.course_modules m
        JOIN public.course_lessons l
            ON l.module_id = m.id
        JOIN public.lesson_assessments a
            ON a.lesson_id = l.id
        JOIN public.lesson_assessment_attempts at
            ON at.assessment_id = a.id
        WHERE m.course_id IN (
            v_old_course_id,
            v_new_course_id
        )
    )
    INTO v_has_attempt;

    IF TG_OP = 'INSERT' THEN
        IF v_has_attempt THEN
            -- Append-only: modul baru hanya boleh ditambahkan sesudah modul
            -- terakhir kursus tujuan, tidak menyisip di tengah.
            SELECT max(m.sort_order)
            INTO v_max_sort_order
            FROM public.course_modules m
            WHERE m.course_id = NEW.course_id;

            IF v_max_sort_order IS NOT NULL
                AND NEW.sort_order <= v_max_sort_order
            THEN
                RAISE EXCEPTION
                    'Tidak dapat menyisipkan modul di tengah kursus yang sudah memiliki pengerjaan asesmen; modul baru harus ditambahkan di urutan terakhir.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF v_has_attempt THEN
            RAISE EXCEPTION
                'Tidak dapat menghapus modul dari kursus yang sudah memiliki pengerjaan asesmen.';
        END IF;

        RETURN OLD;
    END IF;

    IF v_has_attempt THEN
        IF NEW.id IS DISTINCT FROM OLD.id
            OR NEW.course_id IS DISTINCT FROM OLD.course_id
            OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
            OR NEW.is_published IS DISTINCT FROM OLD.is_published
        THEN
            RAISE EXCEPTION
                'Struktur modul tidak dapat diubah karena kursus sudah memiliki pengerjaan asesmen.';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

commit;
