// ============================================================
// Materi Bahasa Indonesia TKA dari DATABASE — tahap 2.
// 12 topik B01–B12 tersimpan sebagai pelajaran pada kursus
// "Persiapan TKA Bahasa Indonesia SD/MI Kelas 6" (2 modul:
// Teks Informasi B01–B06, Teks Fiksi B07–B12). Halaman materi
// portal membaca pelajaran yang sama dengan katalog Materi
// Belajar — satu sumber, tidak di-hardcode ulang di frontend.
//
// Aturan tampil mengikuti RLS + filter halaman belajar biasa:
// hanya modul terbit + pelajaran terbit pada kursus Published
// yang terbaca siswa. Kursus ini Premium, jadi RLS juga
// membatasi pembacaan pada akun Premium aktif/admin. Bila
// pelajaran belum terbit atau akun belum berhak, fungsi ini
// mengembalikan null dan halaman menampilkan status jujur —
// bukan halaman kosong dan bukan materi karangan.
//
// Isi pelajaran berupa dokumen TipTap dengan satu node
// `codePreview`; HTML mandiri (dengan <style> sendiri) ada di
// attrs.code dan dirender halaman materi di iframe sandbox
// tanpa skrip.
// ============================================================

import { supabase } from "@/lib/supabase";
import { getTkaTopic } from "./topics";

/** Kursus TKA Bahasa Indonesia di database (Published, Premium). */
export const TKA_KURSUS_BAHASA_INDONESIA_ID =
  "9e455ef8-675b-5e16-8eb1-fddb68cf22e0";

export interface TkaMateriDb {
  lessonId: string;
  /** Judul pelajaran di database, mis. "B01 — Sampah Plastik di Laut". */
  title: string;
  /** Judul modul, mis. "Teks Informasi" / "Teks Fiksi". */
  moduleTitle: string;
  /** HTML mandiri dari node codePreview pelajaran. */
  html: string;
}

/** Kode topik BI dari nomor portal: 1 -> "B01", ..., 12 -> "B12". */
export function tkaKodeBahasaIndonesia(nomor: number): string {
  return `B${String(nomor).padStart(2, "0")}`;
}

/**
 * Mengambil HTML dari node `codePreview` pertama di dokumen
 * TipTap `content_json`. Mengembalikan null bila dokumen tidak
 * berbentuk seperti itu atau HTML-nya kosong.
 */
export function extractCodePreviewHtml(contentJson: unknown): string | null {
  const kunjungi = (node: unknown): string | null => {
    if (!node || typeof node !== "object") return null;
    const obj = node as Record<string, unknown>;
    if (obj.type === "codePreview") {
      const attrs = obj.attrs as Record<string, unknown> | undefined;
      const code = attrs?.code;
      if (typeof code === "string" && code.trim() !== "") return code;
    }
    const content = obj.content;
    if (Array.isArray(content)) {
      for (const anak of content) {
        const hasil = kunjungi(anak);
        if (hasil) return hasil;
      }
    }
    return null;
  };
  return kunjungi(contentJson);
}

/**
 * Mengambil materi satu topik Bahasa Indonesia dari database
 * berdasarkan slug portal (mis. "b01-sampah-plastik-di-laut").
 * Pelajaran dicocokkan lewat awalan judul "B01 — " dst.
 * Mengembalikan null bila topik tidak dikenal, modul/pelajaran
 * belum terbit, akun belum berhak membaca (RLS Premium), atau
 * isi pelajaran tidak memuat HTML codePreview.
 */
export async function fetchTkaMateriBahasaIndonesia(
  topicSlug: string
): Promise<TkaMateriDb | null> {
  const topic = getTkaTopic("sd", "bahasa-indonesia", topicSlug);
  if (!topic) return null;
  const kode = tkaKodeBahasaIndonesia(topic.nomor);

  const { data: modules, error: moduleError } = await supabase
    .from("course_modules")
    .select("id, title, sort_order")
    .eq("course_id", TKA_KURSUS_BAHASA_INDONESIA_ID)
    .eq("is_published", true)
    .order("sort_order", { ascending: true });
  if (moduleError) throw moduleError;
  if (!modules || modules.length === 0) return null;

  const moduleIds = modules.map((m) => String(m.id));
  const { data: lessons, error: lessonError } = await supabase
    .from("course_lessons")
    .select("id, module_id, title, content_json, sort_order")
    .in("module_id", moduleIds)
    .eq("is_published", true)
    .order("sort_order", { ascending: true });
  if (lessonError) throw lessonError;

  const lesson = (lessons ?? []).find((row) =>
    String(row.title ?? "").startsWith(`${kode} — `)
  );
  if (!lesson) return null;

  const html = extractCodePreviewHtml(lesson.content_json);
  if (!html) return null;

  const moduleRow = modules.find((m) => String(m.id) === String(lesson.module_id));
  return {
    lessonId: String(lesson.id),
    title: String(lesson.title),
    moduleTitle: String(moduleRow?.title ?? ""),
    html,
  };
}
