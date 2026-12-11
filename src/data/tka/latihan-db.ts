// ============================================================
// Latihan TKA dari DATABASE — tahap 2 (2026-12-11).
// Menggantikan seed lokal `latihan-contoh.ts` (dihapus).
//
// Alur:
// - Satu set latihan = satu `exam_packages` (judul di bawah)
//   berisi 15 baris `questions`, diambil lewat RPC
//   `get_tka_latihan_set` (SECURITY DEFINER, migrasi
//   20261211080000). Siswa TIDAK membaca tabel `questions`
//   langsung (RLS hanya mengizinkan admin) — RPC-lah yang
//   membacanya, dan RPC hanya melayani set Latihan TKA
//   yang aktif + terbit.
// - Baris database diturunkan jenisnya dengan
//   `fromDbLatihanQuestion` (lihat topics.ts), diurutkan
//   per jenis (PG, Benar/Salah, Jawaban Ganda), lalu
//   divalidasi 5/5/5. Set yang komposisinya salah TIDAK
//   tampil sebagai kuis — sama seperti perilaku seed dulu.
// - Ketersediaan set untuk portal & pemilih level dibaca
//   dari `exam_packages` (satu kueri per mata pelajaran).
//   Bila kueri itu gagal atau kosong, ketersediaan dianggap
//   TIDAK DIKETAHUI (bukan "tidak tersedia") — halaman kuis
//   lewat RPC tetap menjadi penjaga akhirnya: set yang
//   benar-benar kosong/tidak terbit menampilkan status
//   "belum tersedia", bukan kuis kosong.
// ============================================================

import { supabase } from "@/lib/supabase";
import {
  fromDbLatihanQuestion,
  getTkaLevelInfo,
  getTkaTopic,
  validasiKomposisiLatihan,
  type TkaLevelLatihan,
  type TkaQuestion,
  type TkaSubject,
  type TkaTopic,
} from "./topics";

export type LatihanStatus =
  | { status: "tersedia"; questions: TkaQuestion[] }
  | { status: "belum-tersedia" }
  | {
      status: "komposisi-salah";
      questions: TkaQuestion[];
      errors: string[];
    }
  | { status: "gagal-muat"; pesan: string };

/** Urutan tampil soal di dalam set: PG, Benar/Salah, Jawaban Ganda. */
const URUTAN_JENIS: Record<TkaQuestion["question_type"], number> = {
  pilihan_ganda: 0,
  kompleks_benar_salah: 1,
  kompleks_jawaban_ganda: 2,
};

/**
 * Judul `exam_packages` satu set latihan — HARUS sama persis
 * dengan judul di database (terverifikasi 105/105):
 * - Matematika: "Latihan TKA: {Judul Topik} — {Level}"
 * - Bahasa Indonesia: "Latihan TKA BI {Kode} {Level}: {Judul}"
 *   (Kode = B01–B12 dari nomor topik).
 * Judul Matematika lama memakai awalan "Latihan TKA P1: " —
 * SQL tahap 2 (berkas 05) menghapus "P1";
 * sebelum SQL itu jalan, pencarian memakai judul lama sebagai
 * cadangan (lihat fetchTkaLatihanSet / tkaLatihanTersedia).
 */
export function tkaLatihanPackageTitle(
  mapel: TkaSubject,
  topic: TkaTopic,
  level: TkaLevelLatihan
): string {
  const labelLevel = getTkaLevelInfo(level).label;
  if (mapel === "bahasa-indonesia") {
    const kode = `B${String(topic.nomor).padStart(2, "0")}`;
    return `Latihan TKA BI ${kode} ${labelLevel}: ${topic.judul}`;
  }
  return `Latihan TKA: ${topic.judul} — ${labelLevel}`;
}

/** Judul lama Matematika (sebelum SQL 05) — cadangan pencarian. */
function tkaLatihanPackageTitleLegacy(
  mapel: TkaSubject,
  topic: TkaTopic,
  level: TkaLevelLatihan
): string | null {
  if (mapel !== "matematika") return null;
  const labelLevel = getTkaLevelInfo(level).label;
  return `Latihan TKA P1: ${topic.judul} — ${labelLevel}`;
}

/**
 * Mengambil 15 soal latihan satu topik, satu mapel, satu
 * level dari database, lengkap dengan statusnya. "tersedia"
 * hanya bila komposisi tepat 5/5/5 (divalidasi di sini,
 * bukan di halaman).
 */
export async function fetchTkaLatihanSet(
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): Promise<LatihanStatus> {
  const topic = getTkaTopic(mapel, topicSlug);
  if (!topic) return { status: "belum-tersedia" };
  const judul = tkaLatihanPackageTitle(mapel, topic, level);
  const levelSet = getTkaLevelInfo(level).levelMin;
  try {
    let { data, error } = await supabase.rpc("get_tka_latihan_set", {
      p_title: judul,
    });
    if (error) {
      return { status: "gagal-muat", pesan: error.message };
    }
    let baris = (data as { questions?: unknown } | null)?.questions;
    if (!Array.isArray(baris) || baris.length === 0) {
      // Cadangan: judul lama "Latihan TKA P1: ..." (sebelum SQL 05).
      const judulLama = tkaLatihanPackageTitleLegacy(mapel, topic, level);
      if (judulLama) {
        const cadangan = await supabase.rpc("get_tka_latihan_set", {
          p_title: judulLama,
        });
        if (!cadangan.error) {
          baris = (cadangan.data as { questions?: unknown } | null)
            ?.questions;
        }
      }
    }
    if (!Array.isArray(baris) || baris.length === 0) {
      return { status: "belum-tersedia" };
    }
    const questions = (
      baris as Record<string, unknown>[]
    )
      .map((row) =>
        fromDbLatihanQuestion(
          row as Parameters<typeof fromDbLatihanQuestion>[0],
          levelSet
        )
      )
      .sort(
        (a, b) =>
          URUTAN_JENIS[a.question_type] - URUTAN_JENIS[b.question_type] ||
          a.id.localeCompare(b.id)
      );
    const hasil = validasiKomposisiLatihan(questions);
    if (!hasil.ok) {
      return { status: "komposisi-salah", questions, errors: hasil.errors };
    }
    return { status: "tersedia", questions };
  } catch (err: unknown) {
    return {
      status: "gagal-muat",
      pesan: err instanceof Error ? err.message : "Gagal memuat latihan.",
    };
  }
}

/**
 * Judul-judul set latihan yang terbit untuk satu mata
 * pelajaran (satu kueri `exam_packages`). Mengembalikan
 * `null` bila kueri gagal atau tidak mengembalikan satu
 * pun judul — ketersediaan dianggap TIDAK DIKETAHUI,
 * bukan "tidak tersedia" (penjaga akhirnya tetap halaman
 * kuis lewat RPC).
 */
export async function fetchTkaLatihanTersedia(
  mapel: TkaSubject
): Promise<Set<string> | null> {
  try {
    const { data, error } = await supabase
      .from("exam_packages")
      .select("title")
      .eq("type", "Latihan")
      .eq("is_active", true)
      .eq("is_published", true)
      .eq("status", "Published")
      .like("title", "Latihan TKA%");
    if (error || !data || data.length === 0) return null;
    const awalan =
      mapel === "bahasa-indonesia"
        ? ["Latihan TKA BI "]
        : ["Latihan TKA: ", "Latihan TKA P1: "];
    return new Set(
      (data as { title?: unknown }[])
        .map((row) => String(row.title ?? ""))
        .filter((judul) => awalan.some((a) => judul.startsWith(a)))
    );
  } catch {
    return null;
  }
}

/**
 * Apakah satu set latihan tersedia, menurut peta judul
 * dari `fetchTkaLatihanTersedia`. `null` (tidak diketahui)
 * dianggap tersedia — halaman kuis yang akan memastikan
 * lewat RPC; portal tidak boleh menampilkan set yang
 * terverifikasi ada sebagai "segera hadir" hanya karena
 * kueri ketersediaan gagal.
 */
export function tkaLatihanTersedia(
  tersedia: Set<string> | null,
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): boolean {
  if (tersedia === null) return true;
  const topic = getTkaTopic(mapel, topicSlug);
  if (!topic) return false;
  if (tersedia.has(tkaLatihanPackageTitle(mapel, topic, level))) return true;
  const judulLama = tkaLatihanPackageTitleLegacy(mapel, topic, level);
  return judulLama !== null && tersedia.has(judulLama);
}
