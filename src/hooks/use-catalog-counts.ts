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
      const [courses, freeCourses, exams, lessonCounts] =
        await Promise.all([
          supabase
            .from("courses")
            .select("id", { count: "exact", head: true })
            .eq("status", "Published"),
          supabase
            .from("courses")
            .select("id", { count: "exact", head: true })
            .eq("status", "Published")
            .eq("premium", false),
          // Jumlah paket ujian lewat RPC agregat: count langsung
          // dari client terbatasi RLS (siswa login hanya membaca
          // paket kelasnya), sehingga angkanya salah. RPC hanya
          // mengembalikan total paket terbit.
          supabase.rpc("get_published_exam_package_count"),
          supabase.rpc("get_course_lesson_counts"),
        ]);

      if (!mounted) return;
      if (
        courses.error ||
        freeCourses.error ||
        exams.error ||
        lessonCounts.error
      ) {
        return;
      }

      const lessons = (
        (lessonCounts.data ?? []) as { lesson_count: number }[]
      ).reduce((total, row) => total + Number(row.lesson_count || 0), 0);

      setCatalogCounts({
        courses: courses.count ?? 0,
        freeCourses: freeCourses.count ?? 0,
        lessons,
        exams: Number(exams.data ?? 0),
      });
    }

    loadCounts();

    return () => {
      mounted = false;
    };
  }, [enabled]);

  return catalogCounts;
}
