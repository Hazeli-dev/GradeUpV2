// =====================================================
// SATU SUMBER DATA: PERBANDINGAN GRATIS vs PREMIUM
// =====================================================
//
// Semua tempat yang menampilkan perbedaan Gratis dan Premium
// (tabel di beranda & halaman harga lewat PricingCards, kartu
// Gratis, daftar fitur kartu Premium, dan modal Upgrade
// Premium) membaca dari file ini agar isinya tidak berbeda
// antar tempat.
//
// Angka kursus, kursus gratis, pelajaran, dan paket ujian
// TIDAK ditulis tangan di sini: angka itu dimuat live dari
// database (lihat useCatalogCounts) supaya tabel tidak basi
// saat materi bertambah. Per 22 Desember 2026 angkanya
// 217 kursus terbit, 16 kursus gratis, dan 1.305 paket ujian.
//
// Yang memang statis di sini hanya komposisi Persiapan TKA
// (tidak ada RPC agregat untuk rincian latihan/tryout per
// jenjang). Per 15 Desember 2026: SD 105 latihan + 16 tryout,
// SMP 105 latihan + 16 tryout, SMA 123 latihan + 24 tryout
// (Bahasa Inggris hanya untuk SMA). Perbarui konstanta di
// bawah bila komposisi TKA berubah.
//
// Aturan kejujuran yang dijaga file ini:
// - Paket ujian TIDAK diklaim gratis, kecuali jatah coba
//   Persiapan TKA: 1 latihan + tryout ANCHOR untuk tiap
//   mapel TKA di tiap jenjang; sisanya Premium.
// - Video penjelasan hanya disebut pada pelajaran yang
//   sudah ada videonya (ditambah bertahap), bukan seolah
//   semua pelajaran sudah bervideo.
// - Harga Premium tidak ditulis di sini: sumber kebenaran
//   harga adalah tabel premium_plans di database.

export interface CatalogCounts {
  courses: number;
  freeCourses: number;
  lessons: number;
  exams: number;
}

export interface ComparisonRow {
  feature: string;
  free: string | boolean;
  premium: string | boolean;
}

/** Komposisi Persiapan TKA per 15 Desember 2026 (lihat catatan di atas). */
export const TKA_TOTALS = {
  latihan: 333,
  tryout: 56,
} as const;

const fmt = (n: number) => n.toLocaleString("id-ID");

/** Baris tabel "Bandingkan Gratis dan Premium". */
export function buildFreeVsPremiumRows(
  counts: CatalogCounts | null
): ComparisonRow[] {
  return [
    {
      feature: "Materi belajar",
      free: counts
        ? `${fmt(counts.freeCourses)} kursus gratis: Level 1 SD + Matematika Bilangan & Operasi Hitung di tiap fase`
        : "Kursus gratis: Level 1 SD + Matematika Bilangan & Operasi Hitung di tiap fase",
      premium: counts
        ? `Semua ${fmt(counts.courses)} kursus · ${fmt(counts.lessons)} pelajaran SD, SMP & SMA`
        : "Semua kursus SD, SMP & SMA",
    },
    {
      feature: "PAI, PJOK & mata pelajaran pilihan",
      free: "PAI, PJOK & Seni Teater Level 1 termasuk kursus gratis",
      premium:
        "PAI & PJOK lengkap SD–SMA, plus mapel pilihan: Koding & Kecerdasan Artifisial, Seni Teater, Antropologi, Tingkat Lanjut, dan 6 bahasa asing pilihan (Arab, Jepang, Jerman, Korea, Mandarin, Prancis)",
    },
    {
      feature: "Paket ujian & try out",
      free: "Hanya jatah coba TKA di bawah — paket ujian lain khusus Premium",
      premium: counts
        ? `${fmt(counts.exams)} paket ujian SD, SMP & SMA`
        : "Paket ujian SD, SMP & SMA",
    },
    {
      feature: "Persiapan TKA SD, SMP & SMA",
      free: "Coba gratis per jenjang: 1 latihan + tryout ANCHOR untuk tiap mapel TKA",
      premium: `Semua ${fmt(TKA_TOTALS.latihan)} set latihan + ${fmt(TKA_TOTALS.tryout)} tryout TKA SD, SMP & SMA (Matematika, Bahasa Indonesia, dan Bahasa Inggris untuk SMA)`,
    },
    {
      feature: "Video penjelasan materi di dalam pelajaran",
      free: "Pada kursus gratis yang sudah ada videonya",
      premium:
        "Pada kursus Premium yang sudah ada videonya, ditambah bertahap",
    },
    {
      feature: "Pembahasan setiap soal ujian",
      free: false,
      premium: true,
    },
    {
      feature: "Ulangi soal yang salah sampai bisa",
      free: false,
      premium: true,
    },
    {
      feature: "Coba soal gratis tanpa daftar",
      free: true,
      premium: true,
    },
    {
      feature: "Target belajar mingguan, streak, XP & badge",
      free: true,
      premium: true,
    },
    {
      feature: "Rekomendasi materi sesuai kelas",
      free: true,
      premium: true,
    },
    {
      feature: "Game belajar (Matematika Kilat, Teka-Teki Silang, dll.)",
      free: true,
      premium: true,
    },
    {
      feature: "Sertifikat kursus & laporan untuk orang tua",
      free: true,
      premium: true,
    },
    {
      feature: "Riwayat pembayaran, invoice & email bukti bayar",
      free: false,
      premium: true,
    },
    {
      feature: "Pengingat sebelum Premium berakhir",
      free: false,
      premium: true,
    },
  ];
}

/** Fitur kartu Gratis (beranda & halaman harga). */
export function freePlanFeatures(
  counts: CatalogCounts | null
): string[] {
  return [
    "Coba soal gratis, tanpa perlu daftar",
    counts
      ? `${fmt(counts.freeCourses)} kursus gratis: Level 1 SD (termasuk PAI & PJOK) + Matematika Bilangan & Operasi Hitung di tiap fase`
      : "Kursus gratis: Level 1 SD (termasuk PAI & PJOK) + Matematika Bilangan & Operasi Hitung di tiap fase",
    "Coba TKA SD, SMP & SMA: 1 latihan + tryout ANCHOR per mapel-jenjang",
    "Target belajar mingguan, streak, XP & badge",
    "Game belajar & rekomendasi sesuai kelas",
    "Sertifikat kursus & laporan untuk orang tua",
  ];
}

/**
 * Snapshot statis fitur Gratis untuk data marketing; tampilan
 * kartu memakai freePlanFeatures(counts) agar angkanya live.
 * Angka 16 adalah jumlah kursus gratis per 22 Desember 2026.
 */
export const FREE_PLAN_FEATURES: string[] = freePlanFeatures({
  courses: 217,
  freeCourses: 16,
  lessons: 0,
  exams: 1305,
});

/**
 * Daftar fitur Premium cadangan untuk kartu harga dan modal
 * Upgrade Premium, dipakai bila admin belum mengisi daftar
 * fitur pada paket di database (premium_plans.features).
 */
export function premiumPlanFeatures(
  counts: CatalogCounts | null
): string[] {
  return [
    counts
      ? `Semua ${fmt(counts.courses)} kursus SD, SMP & SMA, termasuk PAI, PJOK & mapel pilihan`
      : "Semua materi SD, SMP & SMA, termasuk PAI, PJOK & mapel pilihan",
    counts
      ? `${fmt(counts.exams)} paket ujian + pembahasan`
      : "Paket ujian + pembahasan",
    `Persiapan TKA SD, SMP & SMA lengkap (${fmt(TKA_TOTALS.latihan)} set latihan + ${fmt(TKA_TOTALS.tryout)} tryout)`,
    "Video penjelasan pada pelajaran yang sudah ada videonya",
    "Ulangi soal yang salah sampai bisa",
    "Sertifikat, laporan orang tua & pengingat Premium",
  ];
}
