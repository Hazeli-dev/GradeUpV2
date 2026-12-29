// ============================================================
// Akses Gratis / Premium portal TKA — keputusan harga user
// 2026-12-11, diperluas ke SMP/SMA: tiap mata pelajaran pada
// tiap jenjang memberi 1 set latihan GRATIS (topik pertama,
// level Mudah) dan 1 tryout GRATIS (ANCHOR); set latihan dan
// tryout lainnya Premium.
//
// Berkas ini sumber kebenaran di frontend untuk lencana
// "Gratis"/"Premium" dan gerbang halaman. Penegakan di server:
// - Latihan: RPC `get_tka_latihan_set(p_title, p_grade)`
//   menolak set Premium untuk siswa tanpa Premium aktif,
//   kecuali judul set gratis / flag `premium=false`.
// - Tryout: flag `exam_packages.premium` + pengecualian
//   ANCHOR di `start_exam_secure` (kategori `TKA %`).
// Bila pilihan gratis berubah, ubah berkas ini, migrasi SQL
// akses TKA, dan docs/tka-smp-sma.md bersama-sama.
// ============================================================

import type { TkaJenjang, TkaLevelLatihan, TkaSubject } from "./topics";

export interface TkaLatihanGratisInfo {
  slug: string;
  level: TkaLevelLatihan;
  label: string;
}

/** Set latihan gratis per jenjang dan mata pelajaran. */
export const TKA_LATIHAN_GRATIS: Record<
  TkaJenjang,
  Partial<Record<TkaSubject, TkaLatihanGratisInfo>>
> = {
  sd: {
    matematika: {
      slug: "pecahan-senilai",
      level: "mudah",
      label: "Pecahan Senilai · Level Mudah",
    },
    "bahasa-indonesia": {
      slug: "b01-sampah-plastik-di-laut",
      level: "mudah",
      label: "Sampah Plastik di Laut (B01) · Level Mudah",
    },
  },
  smp: {
    matematika: {
      slug: "t01-bilangan-real-dan-perbandingan",
      level: "mudah",
      label: "Bilangan Real dan Perbandingan · Level Mudah",
    },
    "bahasa-indonesia": {
      slug: "b01-mangrove-benteng-alami-pesisir",
      level: "mudah",
      label: "Mangrove, Benteng Alami Pesisir (B01) · Level Mudah",
    },
  },
  sma: {
    matematika: {
      slug: "m01-bilangan-real-dan-operasinya",
      level: "mudah",
      label: "Bilangan Real dan Operasinya · Level Mudah",
    },
    "bahasa-indonesia": {
      slug: "b01-mangrove-benteng-pesisir-nusantara",
      level: "mudah",
      label: "Mangrove, Benteng Pesisir Nusantara (B01) · Level Mudah",
    },
    "bahasa-inggris": {
      slug: "e01-the-old-library-on-the-hill",
      level: "mudah",
      label: "The Old Library on the Hill (E01) · Level Mudah",
    },
  },
};

/** Tryout gratis per mata pelajaran-jenjang (nama tryout). */
export const TKA_TRYOUT_GRATIS = "ANCHOR";

/** Info set latihan gratis satu jenjang-mapel (selalu ada). */
export function tkaLatihanGratisInfo(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): TkaLatihanGratisInfo {
  const info = TKA_LATIHAN_GRATIS[jenjang][mapel];
  if (!info) {
    throw new Error("Latihan gratis untuk mata pelajaran ini sedang disiapkan.");
  }
  return info;
}

/** Apakah satu set latihan termasuk yang gratis. */
export function tkaLatihanGratis(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): boolean {
  const gratis = TKA_LATIHAN_GRATIS[jenjang][mapel];
  return !!gratis && gratis.slug === topicSlug && gratis.level === level;
}

/** Apakah topik ini memuat set latihan gratis (untuk kartu topik). */
export function tkaTopikPunyaLatihanGratis(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  topicSlug: string
): boolean {
  return TKA_LATIHAN_GRATIS[jenjang][mapel]?.slug === topicSlug;
}

/** Apakah satu tryout termasuk yang gratis. */
export function tkaTryoutGratis(name: string): boolean {
  return name.trim().toUpperCase() === TKA_TRYOUT_GRATIS;
}
