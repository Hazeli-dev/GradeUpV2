import { useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";
import type { CatalogCounts } from "@/data/premium-comparison";

/**
 * Angka nyata katalog untuk perbandingan Gratis vs Premium
 * (kartu harga, tabel perbandingan, modal Upgrade Premium):
 * dimuat live dari database, bukan ditulis tangan, agar tidak
 * basi saat materi bertambah. Bila gagal dimuat, hasilnya
 * null dan tampilan memakai redaksi tanpa angka — bukan
 * angka karangan.
 *
 * `enabled` memungkinkan pemanggil menunda permintaan sampai
 * memang dibutuhkan (mis. modal yang belum dibuka).
 */
export function useCatalogCounts(enabled = true): CatalogCounts | null {
  const [catalogCounts, setCatalogCounts] =
    useState<CatalogCounts | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;

    async function loadCounts() {
      // Semua angka lewat RPC agregat. Count langsung dari
      // client terbatasi RLS dan untuk pengunjung anonim
      // terbukti mengembalikan 0/null padahal kursusnya ada,
      // sehingga beranda pernah menampilkan "0 kursus gratis".
      // RPC hanya mengembalikan total terbit.
      const [courseCounts, exams, lessonCounts] = await Promise.all([
        supabase.rpc("get_published_course_counts"),
        supabase.rpc("get_published_exam_package_count"),
        supabase.rpc("get_course_lesson_counts"),
      ]);

      if (!mounted) return;
      if (courseCounts.error || exams.error || lessonCounts.error) {
        return;
      }

      const lessons = (
        (lessonCounts.data ?? []) as { lesson_count: number }[]
      ).reduce((total, row) => total + Number(row.lesson_count || 0), 0);

      const row = (
        (courseCounts.data ?? []) as {
          courses: number;
          free_courses: number;
        }[]
      )[0];
      const counts: CatalogCounts = {
        courses: Number(row?.courses ?? 0),
        freeCourses: Number(row?.free_courses ?? 0),
        lessons,
        exams: Number(exams.data ?? 0),
      };

      // Angka nol/kosong berarti data belum pasti: tampilkan
      // redaksi tanpa angka, jangan klaim "0 kursus gratis".
      if (
        counts.courses <= 0 ||
        counts.freeCourses <= 0 ||
        counts.lessons <= 0 ||
        counts.exams <= 0
      ) {
        return;
      }

      setCatalogCounts(counts);
    }

    loadCounts();

    return () => {
      mounted = false;
    };
  }, [enabled]);

  return catalogCounts;
}
