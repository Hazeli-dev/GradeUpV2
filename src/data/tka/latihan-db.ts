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
// - Akses: 1 set gratis per mapel, sisanya Premium
//   (akses.ts); RPC menegakkan gerbang Premium di server.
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
  getTkaSubject,
  getTkaTopic,
  validasiKomposisiLatihan,
  type TkaJenjang,
  type TkaLevelLatihan,
  type TkaQuestion,
  type TkaSubject,
  type TkaTopic,
} from "./topics";
import { pesanErrorSiswa } from "@/lib/pesan-error";

export type LatihanStatus =
  | { status: "tersedia"; questions: TkaQuestion[] }
  | { status: "belum-tersedia" }
  // Set Premium dibuka siswa tanpa Premium aktif — RPC menolak
  // di server; halaman menampilkan pesan Premium yang jelas.
  | { status: "premium" }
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
 * Kode topik pada judul paket/pelajaran database, mis.
 * topik 1 Matematika SMP = "T01", Bahasa Indonesia = "B01",
 * Matematika SMA = "M01", Bahasa Inggris SMA = "E01".
 * Kode ini bagian dari judul paket yang terbit, jadi
 * frontend wajib memakainya apa adanya.
 */
export function tkaKodeTopik(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  nomor: number
): string {
  const awalan =
    mapel === "bahasa-indonesia"
      ? "B"
      : mapel === "bahasa-inggris"
        ? "E"
        : jenjang === "sma"
          ? "M"
          : "T";
  return `${awalan}${String(nomor).padStart(2, "0")}`;
}

/**
 * Judul kanonis `exam_packages` satu set latihan — PERSIS
 * judul paket yang terbit di database (direkonsiliasi
 * 15 Desember 2026; judul adalah kunci lookup RPC, jadi
 * jangan diubah sepihak):
 * - SD Matematika: "Latihan TKA: {Judul Topik} — {Level}" (lama)
 * - SD Bahasa Indonesia: "Latihan TKA BI {Kode} {Level}: {Judul}"
 * - SMP Matematika: "Latihan TKA SMP Matematika {Kode} {Level}: {Judul}"
 * - SMP Bahasa Indonesia: "Latihan TKA SMP BI {Kode} {Level}: {Judul}"
 * - SMA: "Latihan TKA SMA {Mapel} {Kode} {Judul} — {Level}"
 */
export function tkaLatihanPackageTitle(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topic: TkaTopic,
  level: TkaLevelLatihan
): string {
  const labelLevel = getTkaLevelInfo(level).label;
  const kode = tkaKodeTopik(jenjang, mapel, topic.nomor);
  if (jenjang === "sd" && mapel === "bahasa-indonesia") {
    return `Latihan TKA BI ${kode} ${labelLevel}: ${topic.judul}`;
  }
  if (jenjang === "sd") {
    return `Latihan TKA: ${topic.judul} — ${labelLevel}`;
  }
  if (jenjang === "smp") {
    const mapelLabel = mapel === "bahasa-indonesia" ? "BI" : "Matematika";
    return `Latihan TKA SMP ${mapelLabel} ${kode} ${labelLevel}: ${topic.judul}`;
  }
  const subject = getTkaSubject(jenjang, mapel);
  return `Latihan TKA SMA ${subject.label} ${kode} ${topic.judul} — ${labelLevel}`;
}

/**
 * Judul kanonis tryout (untuk seeding/kontrak data; portal
 * membaca tryout lewat kategori + grade, bukan judul persis)
 * — persis judul yang terbit di database:
 * - SD Matematika: "Tryout TKA — {NAMA}" (lama)
 * - SD Bahasa Indonesia: "Tryout TKA BI — {NAMA}" (lama)
 * - SMP Matematika: "Tryout TKA SMP Matematika — {NAMA}"
 * - SMP Bahasa Indonesia: "Tryout TKA SMP BI — {NAMA}"
 * - SMA: "Tryout TKA SMA {Mapel} — {NAMA}"
 */
export function tkaTryoutPackageTitle(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  name: string
): string {
  const nama = name.trim().toUpperCase();
  if (jenjang === "sd") {
    return mapel === "bahasa-indonesia"
      ? `Tryout TKA BI — ${nama}`
      : `Tryout TKA — ${nama}`;
  }
  if (jenjang === "smp" && mapel === "bahasa-indonesia") {
    return `Tryout TKA SMP BI — ${nama}`;
  }
  const subject = getTkaSubject(jenjang, mapel);
  return `Tryout TKA ${jenjang.toUpperCase()} ${subject.label} — ${nama}`;
}

/**
 * Semua judul yang mungkin untuk satu set selama masa transisi
 * pembersihan penamaan lama di database. Judul kanonis dicoba
 * lebih dulu; judul lama Matematika SD hanya menjadi cadangan
 * sampai SQL pembersihan diterapkan. Judul internal ini tidak
 * pernah ditampilkan ke siswa.
 */
export function tkaLatihanPackageTitles(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topic: TkaTopic,
  level: TkaLevelLatihan
): string[] {
  const kanonis = tkaLatihanPackageTitle(jenjang, mapel, topic, level);
  if (!(jenjang === "sd" && mapel === "matematika")) return [kanonis];
  const labelLevel = getTkaLevelInfo(level).label;
  return [kanonis, `Latihan TKA P1: ${topic.judul} — ${labelLevel}`];
}

/**
 * Mengambil 15 soal latihan satu topik, satu mapel, satu
 * level dari database, lengkap dengan statusnya. "tersedia"
 * hanya bila komposisi tepat 5/5/5 (divalidasi di sini,
 * bukan di halaman).
 */
export async function fetchTkaLatihanSet(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): Promise<LatihanStatus> {
  const topic = getTkaTopic(jenjang, mapel, topicSlug);
  if (!topic) return { status: "belum-tersedia" };
  const levelSet = getTkaLevelInfo(level).levelMin;
  try {
    let baris: unknown = null;
    for (const judul of tkaLatihanPackageTitles(jenjang, mapel, topic, level)) {
      const { data, error } = await supabase.rpc("get_tka_latihan_set", {
        p_title: judul,
        p_grade: getTkaSubject(jenjang, mapel).grade,
      });
      if (error) {
        // Gerbang Premium RPC (migrasi 20261211090000): set
        // Premium untuk siswa Free bukan kegagalan muat.
        if (/premium/i.test(error.message)) return { status: "premium" };
        return {
          status: "gagal-muat",
          pesan: pesanErrorSiswa(error, "Gagal memuat latihan."),
        };
      }
      baris = (data as { questions?: unknown } | null)?.questions;
      if (Array.isArray(baris) && baris.length > 0) break;
    }
    if (!Array.isArray(baris) || baris.length === 0) {
      return { status: "belum-tersedia" };
    }
    const questions = (
      baris as Record<string, unknown>[]
    )
      .map((row) =>
        fromDbLatihanQuestion(
          row as unknown as Parameters<typeof fromDbLatihanQuestion>[0],
          levelSet
        )
      )
      .sort(
        (a, b) =>
          URUTAN_JENIS[a.question_type] - URUTAN_JENIS[b.question_type] ||
          a.level - b.level ||
          a.id.localeCompare(b.id)
      );
    const hasil = validasiKomposisiLatihan(questions);
    if (!hasil.ok) {
      console.error("[GradeUp] Komposisi set latihan belum sesuai:", hasil.errors);
      return { status: "komposisi-salah", questions, errors: hasil.errors };
    }
    return { status: "tersedia", questions };
  } catch (err: unknown) {
    return {
      status: "gagal-muat",
      pesan: pesanErrorSiswa(err, "Gagal memuat latihan."),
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
  jenjang: TkaJenjang,
  mapel: TkaSubject
): Promise<Set<string> | null> {
  const subject = getTkaSubject(jenjang, mapel);
  try {
    const { data, error } = await supabase
      .from("exam_packages")
      .select("title")
      .eq("category", subject.category)
      .eq("type", "Latihan")
      .eq("grade", subject.grade)
      .eq("is_active", true)
      .eq("is_published", true)
      .eq("status", "Published")
      .like("title", "Latihan TKA%");
    if (error || !data || data.length === 0) return null;
    const awalan =
      jenjang === "sd" && mapel === "bahasa-indonesia"
        ? ["Latihan TKA BI "]
        : jenjang === "sd"
          ? ["Latihan TKA: ", "Latihan TKA P1: "]
          : jenjang === "smp"
            ? [
                `Latihan TKA SMP ${mapel === "bahasa-indonesia" ? "BI" : "Matematika"} `,
              ]
            : [`Latihan TKA SMA ${subject.label} `];
    return new Set(
      (data as { title?: unknown }[])
        .map((row) => String(row.title ?? ""))
        .filter((judul) => awalan.some((prefix) => judul.startsWith(prefix)))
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
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): boolean {
  if (tersedia === null) return true;
  const topic = getTkaTopic(jenjang, mapel, topicSlug);
  if (!topic) return false;
  return tkaLatihanPackageTitles(jenjang, mapel, topic, level).some((judul) =>
    tersedia.has(judul)
  );
}
