// ============================================================
// Akses Gratis / Premium portal TKA — keputusan harga user
// 2026-12-11: tiap mata pelajaran memberi 1 set latihan GRATIS
// dan 1 tryout GRATIS; set latihan dan tryout lainnya Premium.
//
// Pilihan gratis (satu per mata pelajaran):
// - Matematika: latihan Pecahan Senilai level Mudah,
//   tryout ANCHOR.
// - Bahasa Indonesia: latihan topik B01 (Sampah Plastik di
//   Laut) level Mudah, tryout ANCHOR.
//
// Berkas ini sumber kebenaran di frontend untuk lencana
// "Gratis"/"Premium" dan gerbang halaman. Penegakan di server:
// - Latihan: RPC `get_tka_latihan_set` (migrasi 20261211090000)
//   menolak set Premium untuk siswa tanpa Premium aktif,
//   kecuali judul set gratis di bawah / flag `premium=false`.
// - Tryout: flag `exam_packages.premium` (SQL tahap 2 berkas 06
//   / migrasi yang sama) — ANCHOR kedua mapel `premium=false`,
//   tujuh tryout lain per mapel `premium=true`; mesin attempt
//   yang sudah ada menegakkan flag itu.
// Bila pilihan gratis berubah, ubah berkas ini, migrasi/SQL 06,
// dan docs/tka-revisi-komposisi.md bersama-sama.
// ============================================================

import type { TkaLevelLatihan, TkaSubject } from "./topics";

/** Set latihan gratis per mata pelajaran (slug topik + level). */
export const TKA_LATIHAN_GRATIS: Record<
  TkaSubject,
  { slug: string; level: TkaLevelLatihan; label: string }
> = {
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
};

/** Tryout gratis per mata pelajaran (nama tryout). */
export const TKA_TRYOUT_GRATIS = "ANCHOR";

/** Apakah satu set latihan termasuk yang gratis. */
export function tkaLatihanGratis(
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): boolean {
  const gratis = TKA_LATIHAN_GRATIS[mapel];
  return gratis.slug === topicSlug && gratis.level === level;
}

/** Apakah topik ini memuat set latihan gratis (untuk kartu topik). */
export function tkaTopikPunyaLatihanGratis(
  mapel: TkaSubject,
  topicSlug: string
): boolean {
  return TKA_LATIHAN_GRATIS[mapel].slug === topicSlug;
}

/** Apakah satu tryout termasuk yang gratis. */
export function tkaTryoutGratis(name: string): boolean {
  return name.trim().toUpperCase() === TKA_TRYOUT_GRATIS;
}
