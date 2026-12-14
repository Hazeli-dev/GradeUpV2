// ============================================================
// Materi TKA dari DATABASE.
// Topik Bahasa Indonesia SD (B01–B12) dan SELURUH topik
// SMP/SMA tersimpan sebagai pelajaran pada kursus
// "Persiapan TKA <mapel> <jenjang>" (modul = elemen/jenis
// teks, pelajaran berkode T01/B01/M01/E01 dst.). Halaman
// materi portal membaca pelajaran yang sama dengan katalog
// Materi Belajar — satu sumber, tidak di-hardcode ulang di
// frontend. Pengecualian: Matematika SD materinya
// terstruktur di topics.ts, jadi tidak dibaca dari sini.
//
// Aturan tampil mengikuti RLS + filter halaman belajar biasa:
// hanya modul terbit + pelajaran terbit pada kursus Published
// yang terbaca siswa. Kursus-kursus ini Premium, jadi RLS juga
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
import { tkaKodeTopik } from "./latihan-db";
import {
  getTkaTopic,
  type TkaJenjang,
  type TkaSubject,
} from "./topics";

/** Kursus TKA Bahasa Indonesia SD di database (Published, Premium). */
export const TKA_KURSUS_BAHASA_INDONESIA_ID =
  "9e455ef8-675b-5e16-8eb1-fddb68cf22e0";

/**
 * ID kursus materi TKA per jenjang dan mata pelajaran.
 * Matematika SD sengaja tidak ada (materi terstruktur di
 * topics.ts). ID dicocokkan dengan database 15 Desember 2026.
 */
export const TKA_KURSUS_ID: Record<
  TkaJenjang,
  Partial<Record<TkaSubject, string>>
> = {
  sd: {
    "bahasa-indonesia": TKA_KURSUS_BAHASA_INDONESIA_ID,
  },
  smp: {
    matematika: "fce6f1ef-cb60-506e-9089-d2f25e4ff24a",
    "bahasa-indonesia": "308c2f06-ab53-5558-981a-c6acbee588b1",
  },
  sma: {
    matematika: "15ef6b3e-5266-5088-b108-beb40b18e891",
    "bahasa-indonesia": "feb9a86d-d399-5d7a-8a95-b196055d75a3",
    "bahasa-inggris": "e2669cfc-c581-51aa-8eee-26d33e952cd1",
  },
};

export interface TkaMateriDb {
  lessonId: string;
  /** Judul pelajaran di database, mis. "B01 — Mangrove, Benteng Alami Pesisir". */
  title: string;
  /** Judul modul, mis. "Teks Informasi" / "Bilangan". */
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
 * Mengambil materi satu topik dari database berdasarkan
 * jenjang, mata pelajaran, dan slug portal. Pelajaran
 * dicocokkan lewat awalan judul berkode topik
 * ("T01 — ", "B01 — ", "M01 — ", "E01 — " dst.).
 * Mengembalikan null bila topik tidak dikenal, kursusnya
 * tidak dibaca dari database (Matematika SD), modul/pelajaran
 * belum terbit, akun belum berhak membaca (RLS Premium), atau
 * isi pelajaran tidak memuat HTML codePreview.
 */
export async function fetchTkaMateri(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topicSlug: string
): Promise<TkaMateriDb | null> {
  const topic = getTkaTopic(jenjang, mapel, topicSlug);
  if (!topic) return null;
  const courseId = TKA_KURSUS_ID[jenjang][mapel];
  if (!courseId) return null;
  const kode = tkaKodeTopik(jenjang, mapel, topic.nomor);

  const { data: modules, error: moduleError } = await supabase
    .from("course_modules")
    .select("id, title, sort_order")
    .eq("course_id", courseId)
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

/**
 * Pembungkus lama khusus Bahasa Indonesia SD — dipertahankan
 * agar pemanggil lama tidak berubah.
 */
export async function fetchTkaMateriBahasaIndonesia(
  topicSlug: string
): Promise<TkaMateriDb | null> {
  return fetchTkaMateri("sd", "bahasa-indonesia", topicSlug);
}
