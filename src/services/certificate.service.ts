import { supabase } from "@/lib/supabase";

/**
 * Sertifikat penyelesaian kursus.
 * Daftar kursus selesai dihitung server (RPC get_my_certificates);
 * sertifikatnya sendiri dibuat di browser siswa, tidak ada file yang
 * disimpan di server. Kegagalan ditangani diam-diam (null) agar
 * halaman tidak rusak, termasuk sebelum SQL fitur ini diterapkan.
 */

export interface Certificate {
  courseId: string;
  courseTitle: string;
  categoryName: string | null;
  lessonsTotal: number;
  completedAt: string | null;
}

export interface MyCertificates {
  studentName: string;
  certificates: Certificate[];
}

function toNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function fetchMyCertificates(): Promise<MyCertificates | null> {
  try {
    const { data, error } = await supabase.rpc("get_my_certificates");
    if (error) throw error;
    if (!data || typeof data !== "object") return null;

    const row = data as Record<string, unknown>;
    const rawCertificates = Array.isArray(row.certificates)
      ? row.certificates
      : [];

    const certificates: Certificate[] = rawCertificates
      .filter(
        (item): item is Record<string, unknown> =>
          !!item && typeof item === "object"
      )
      .map((item) => ({
        courseId: String(item.course_id ?? ""),
        courseTitle: String(item.course_title ?? "Kursus GradeUp"),
        categoryName:
          typeof item.category_name === "string" && item.category_name
            ? item.category_name
            : null,
        lessonsTotal: toNumber(item.lessons_total),
        completedAt:
          typeof item.completed_at === "string" ? item.completed_at : null,
      }))
      .filter((cert) => cert.courseId.length > 0);

    return {
      studentName:
        typeof row.student_name === "string" && row.student_name
          ? row.student_name
          : "Siswa GradeUp",
      certificates,
    };
  } catch (err) {
    console.error("Gagal mengambil sertifikat:", err);
    return null;
  }
}

/**
 * Nomor sertifikat deterministik dari nama siswa + kursus,
 * tanpa tabel tambahan. Contoh: GU-1A2B3C4D.
 */
export function certificateNumber(
  studentName: string,
  courseId: string
): string {
  const input = `${studentName.trim().toLowerCase()}|${courseId}`;
  // FNV-1a 32-bit, cukup untuk nomor tampilan yang stabil.
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `GU-${hex}`;
}
