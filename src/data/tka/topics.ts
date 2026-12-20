// ============================================================
// Persiapan TKA SD/MI Kelas 6 — data portal
// Portal TKA GradeUp: 2 mata pelajaran
// (Matematika, Bahasa Indonesia), 3 jalur (Materi, Latihan,
// Tryout). Navigasi portal: pilih mata pelajaran dulu, lalu
// topik, lalu level latihan.
// ------------------------------------------------------------
// LATIHAN: per topik ada 3 level — Mudah / Sedang / Sukar —
// tiap level 15 soal: 5 Pilihan Ganda + 5 Benar/Salah +
// 5 Jawaban Ganda (lihat LATIHAN_KOMPOSISI). Level angka soal
// tetap 1-5: Mudah = level 1-2, Sedang = level 3,
// Sukar = level 4-5; urutan soal menanjak di dalam set.
// Soal latihan diambil dari DATABASE (tabel `questions`,
// lewat RPC `get_tka_latihan_set` — lihat latihan-db.ts),
// bukan dari seed lokal lagi. Seed lokal latihan-contoh.ts
// sudah dihapus pada tahap 2 (2026-12-11).
// ------------------------------------------------------------
// SOAL DATAR: soal revisi komposisi tersimpan di database
// sebagai PG datar — kolom question_type/level/statements/
// correct_answers masih kosong. Jenis soal diturunkan di
// frontend dari isi baris (`turunkanJenisSoalLatihan` di
// bawah: kunci multi-huruf = Jawaban Ganda; opsi kombinasi
// Benar/Salah = Benar/Salah; sisanya Pilihan Ganda).
// Penurunan ini sudah dibuktikan cocok 100% dengan JSON
// sumber tim materi (1.575 soal latihan, 0 selisih).
// ------------------------------------------------------------
// TRYOUT: 30 soal — 10 Pilihan Ganda + 10 Benar/Salah +
// 10 Jawaban Ganda untuk kedua mata pelajaran, 75 menit
// (TRYOUT_KOMPOSISI / TRYOUT_DURASI_MENIT). Komposisi jenis
// Bahasa Indonesia diselaraskan lewat rekomposisi Tahap 2;
// SQL-nya wajib diterapkan sebelum klaim ini tampil live.
// Timer tryout mengikuti `duration_minutes` tryout di
// `exam_packages`, jadi seed tryout WAJIB mengisi
// duration_minutes = 75.
// Nama tryout yang tampil di portal HANYA namanya
// (ANCHOR, BERLIAN, dst.) — tanpa embel-embel apa pun.
// ------------------------------------------------------------
// KONTRAK DATA:
// - Materi Matematika: satu versi per topik (23 topik).
// - Materi Bahasa Indonesia: 12 topik mengikuti set soal
//   di database (B01–B12, judul = judul teksnya). Isi materi
//   dibaca dari pelajaran kursus TKA Bahasa Indonesia di
//   database (lihat materi-db.ts), bukan di-hardcode di sini.
// - Latihan: 105 set (23 topik Matematika + 12 topik BI,
//   masing-masing 3 level × 15 soal 5/5/5) dari database.
// - Tryout: 16 tryout (8 Matematika + 8 Bahasa Indonesia,
//   ANCHOR–HARAPAN, category "TKA Matematika" /
//   "TKA Bahasa Indonesia", grade 6). Selama tryout belum
//   terbit, halaman tryout menampilkan 8 nama sebagai
//   "segera hadir". Hasil tryout tersimpan seperti tryout
//   GradeUp yang sudah ada: lewat RPC `start_exam_secure` /
//   `submit_exam_session_secure` ke tabel `exam_attempts`
//   (rute attempt yang sudah ada).
// ============================================================
import {
  TKA_TOPIK_SMA_BAHASA_INDONESIA,
  TKA_TOPIK_SMA_BAHASA_INGGRIS,
  TKA_TOPIK_SMA_MATEMATIKA,
  TKA_TOPIK_SMP_BAHASA_INDONESIA,
  TKA_TOPIK_SMP_MATEMATIKA,
} from "./topics-smp-sma";

export const TKA_CATEGORY = "TKA Matematika";
export const TKA_CATEGORY_BAHASA_INDONESIA = "TKA Bahasa Indonesia";
export const TKA_CATEGORY_BAHASA_INGGRIS = "TKA Bahasa Inggris";
export const TKA_SUBJECT = "Matematika";
export const TKA_GRADE = 6;
export const TKA_LEVEL_LABEL = "SD/MI Kelas 6";

/**
 * Jenjang TKA yang dilayani portal — satu menu "Persiapan TKA",
 * pemilih jenjang di dalam portal. SD kelas 6, SMP kelas 9,
 * SMA kelas 12 (mata uji wajib; mapel pilihan SMA belum
 * dilayani). Kisi resmi: Perkaban 047/H/AN/2025 (SD/SMP) dan
 * 045/H/AN/2025 (SMA).
 */
export type TkaJenjang = "sd" | "smp" | "sma";

export interface TkaJenjangInfo {
  id: TkaJenjang;
  /** Label pendek, mis. "SMP". */
  label: string;
  /** Label lengkap, mis. "SMP/MTs Kelas 9". */
  labelLengkap: string;
  /** Kelas akhir jenjang (grade paket di database). */
  grade: number;
}

export const TKA_JENJANGS: TkaJenjangInfo[] = [
  { id: "sd", label: "SD", labelLengkap: "SD/MI Kelas 6", grade: 6 },
  { id: "smp", label: "SMP", labelLengkap: "SMP/MTs Kelas 9", grade: 9 },
  { id: "sma", label: "SMA", labelLengkap: "SMA/MA Kelas 12", grade: 12 },
];

export function parseTkaJenjang(
  value: string | undefined
): TkaJenjang | null {
  if (value === "sd" || value === "smp" || value === "sma") return value;
  return null;
}

export function getTkaJenjang(id: TkaJenjang): TkaJenjangInfo {
  return TKA_JENJANGS.find((j) => j.id === id) ?? TKA_JENJANGS[0];
}

/** Mata pelajaran TKA (SMA menambah Bahasa Inggris wajib). */
export type TkaSubject =
  | "matematika"
  | "bahasa-indonesia"
  | "bahasa-inggris";

export interface TkaSubjectInfo {
  id: TkaSubject;
  jenjang: TkaJenjang;
  /** Label pendek, mis. "Matematika". */
  label: string;
  /** Label lengkap, mis. "Matematika SMP/MTs Kelas 9". */
  labelLengkap: string;
  deskripsi: string;
  /**
   * Kategori `exam_packages` untuk latihan/tryout mapel ini.
   * Kategori sama untuk semua jenjang ("TKA Matematika",
   * "TKA Bahasa Indonesia", "TKA Bahasa Inggris"); jenjang
   * dibedakan kolom `grade` (6/9/12) — persis konten yang
   * terbit di database. Semua kategori TKA berawalan "TKA "
   * — RLS dan start_exam_secure mengecualikan pola
   * `LIKE 'TKA %'` dari gerbang kelas.
   */
  category: string;
  /** Kelas paket di database (6/9/12). */
  grade: number;
  /** Jumlah soal satu tryout sesuai format resmi jenjang ini. */
  tryoutJumlahSoal: number;
  /** Durasi satu tryout (menit) sesuai format resmi. */
  tryoutDurasiMenit: number;
}

// Jumlah topik/set TIDAK ditulis di deskripsi (pernah tampil
// salah sebagai angka tetap) — hitung dari data lewat
// `hitungStatistikTka` di bawah.
export const TKA_SUBJECTS_BY_JENJANG: Record<
  TkaJenjang,
  TkaSubjectInfo[]
> = {
  sd: [
    {
      id: "matematika",
      jenjang: "sd",
      label: "Matematika",
      labelLengkap: "Matematika SD/MI Kelas 6",
      deskripsi:
        "Bilangan, Geometri dan Pengukuran, serta Data — materi, latihan 3 level, dan tryout.",
      category: TKA_CATEGORY,
      grade: 6,
      tryoutJumlahSoal: 30,
      tryoutDurasiMenit: 75,
    },
    {
      id: "bahasa-indonesia",
      jenjang: "sd",
      label: "Bahasa Indonesia",
      labelLengkap: "Bahasa Indonesia SD/MI Kelas 6",
      deskripsi:
        "Membaca teks informasi dan teks fiksi — materi, latihan 3 level, dan tryout.",
      category: TKA_CATEGORY_BAHASA_INDONESIA,
      grade: 6,
      tryoutJumlahSoal: 30,
      tryoutDurasiMenit: 75,
    },
  ],
  smp: [
    {
      id: "matematika",
      jenjang: "smp",
      label: "Matematika",
      labelLengkap: "Matematika SMP/MTs Kelas 9",
      deskripsi:
        "Bilangan, Aljabar, Geometri dan Pengukuran, serta Data dan Peluang — materi, latihan 3 level, dan tryout.",
      category: TKA_CATEGORY,
      grade: 9,
      tryoutJumlahSoal: 30,
      tryoutDurasiMenit: 75,
    },
    {
      id: "bahasa-indonesia",
      jenjang: "smp",
      label: "Bahasa Indonesia",
      labelLengkap: "Bahasa Indonesia SMP/MTs Kelas 9",
      deskripsi:
        "Membaca teks informasi dan teks fiksi: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
      category: TKA_CATEGORY_BAHASA_INDONESIA,
      grade: 9,
      tryoutJumlahSoal: 30,
      tryoutDurasiMenit: 75,
    },
  ],
  sma: [
    {
      id: "matematika",
      jenjang: "sma",
      label: "Matematika",
      labelLengkap: "Matematika SMA/MA Kelas 12",
      deskripsi:
        "Bilangan, Aljabar, Geometri dan Pengukuran, Data dan Peluang, serta Trigonometri — materi, latihan 3 level, dan tryout.",
      category: TKA_CATEGORY,
      grade: 12,
      // Format resmi SMA 2026: Matematika wajib 25 soal/75 menit.
      tryoutJumlahSoal: 25,
      tryoutDurasiMenit: 75,
    },
    {
      id: "bahasa-indonesia",
      jenjang: "sma",
      label: "Bahasa Indonesia",
      labelLengkap: "Bahasa Indonesia SMA/MA Kelas 12",
      deskripsi:
        "Membaca teks informasi dan teks fiksi yang lebih kompleks: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
      category: TKA_CATEGORY_BAHASA_INDONESIA,
      grade: 12,
      tryoutJumlahSoal: 30,
      tryoutDurasiMenit: 75,
    },
    {
      id: "bahasa-inggris",
      jenjang: "sma",
      label: "Bahasa Inggris",
      labelLengkap: "Bahasa Inggris SMA/MA Kelas 12",
      deskripsi:
        "Membaca teks descriptive, recount, narrative, procedure, dan analytical exposition.",
      category: TKA_CATEGORY_BAHASA_INGGRIS,
      grade: 12,
      tryoutJumlahSoal: 30,
      tryoutDurasiMenit: 75,
    },
  ],
};

/** Mata pelajaran SD (kompatibilitas pemanggil lama). */
export const TKA_SUBJECTS: TkaSubjectInfo[] = TKA_SUBJECTS_BY_JENJANG.sd;

export function getTkaSubjects(jenjang: TkaJenjang): TkaSubjectInfo[] {
  return TKA_SUBJECTS_BY_JENJANG[jenjang];
}

/** Apakah mapel ini dilayani pada jenjang tersebut. */
export function tkaMapelTersedia(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): boolean {
  return TKA_SUBJECTS_BY_JENJANG[jenjang].some((s) => s.id === mapel);
}

export function parseTkaSubject(value: string | undefined): TkaSubject | null {
  if (
    value === "matematika" ||
    value === "bahasa-indonesia" ||
    value === "bahasa-inggris"
  )
    return value;
  return null;
}

export function getTkaSubject(
  jenjang: TkaJenjang,
  id: TkaSubject
): TkaSubjectInfo {
  const subjects = TKA_SUBJECTS_BY_JENJANG[jenjang];
  return subjects.find((s) => s.id === id) ?? subjects[0];
}

/** Level latihan per topik: 3 tingkat, tiap tingkat 15 soal. */
export type TkaLevelLatihan = "mudah" | "sedang" | "sukar";

export interface TkaLevelInfo {
  id: TkaLevelLatihan;
  label: string;
  deskripsi: string;
  /** Level angka (1-5) terendah pada tingkat ini. */
  levelMin: 1 | 2 | 3 | 4 | 5;
  /** Level angka (1-5) tertinggi pada tingkat ini. */
  levelMax: 1 | 2 | 3 | 4 | 5;
}

export const TKA_LEVELS_LATIHAN: TkaLevelInfo[] = [
  {
    id: "mudah",
    label: "Mudah",
    deskripsi: "Pondasi konsep — level 1–2",
    levelMin: 1,
    levelMax: 2,
  },
  {
    id: "sedang",
    label: "Sedang",
    deskripsi: "Penerapan — level 3",
    levelMin: 3,
    levelMax: 3,
  },
  {
    id: "sukar",
    label: "Sukar",
    deskripsi: "Penalaran — level 4–5",
    levelMin: 4,
    levelMax: 5,
  },
];

export function parseTkaLevel(value: string | undefined): TkaLevelLatihan | null {
  if (value === "mudah" || value === "sedang" || value === "sukar") return value;
  return null;
}

export function getTkaLevelInfo(id: TkaLevelLatihan): TkaLevelInfo {
  return TKA_LEVELS_LATIHAN.find((l) => l.id === id) ?? TKA_LEVELS_LATIHAN[0];
}

/** Tingkat latihan (Mudah/Sedang/Sukar) untuk satu level angka 1-5. */
export function tkaLevelUntukLevel(level: number): TkaLevelLatihan {
  if (level <= 2) return "mudah";
  if (level === 3) return "sedang";
  return "sukar";
}

// ------------------------------------------------------------
// KOMPOSISI SOAL (revisi 2026-12-11 — berlaku untuk semua
// latihan & tryout TKA; validasi di `validasiKomposisiSoal`
// dan `validasiTryoutPackage` di bawah).
// ------------------------------------------------------------

/** Jumlah soal satu set latihan (per topik, per level). */
export const LATIHAN_JUMLAH_SOAL = 15;
/** Komposisi satu set latihan: 5 + 5 + 5. */
export const LATIHAN_KOMPOSISI: Record<TkaQuestionType, number> = {
  pilihan_ganda: 5,
  kompleks_benar_salah: 5,
  kompleks_jawaban_ganda: 5,
};

/** Jumlah soal satu tryout. */
export const TRYOUT_JUMLAH_SOAL = 30;
/** Komposisi satu tryout: 10 + 10 + 10. */
export const TRYOUT_KOMPOSISI: Record<TkaQuestionType, number> = {
  pilihan_ganda: 10,
  kompleks_benar_salah: 10,
  kompleks_jawaban_ganda: 10,
};

/** Durasi satu tryout (menit) — sama dengan TKA resmi 2026. */
export const TRYOUT_DURASI_MENIT = 75;

/** Jumlah tryout per mata pelajaran yang ditampilkan portal. */
export const TKA_JUMLAH_TRYOUT = 8;

export const TKA_TRYOUT_NAMES = [
  "ANCHOR",
  "BERLIAN",
  "CERDAS",
  "DELTA",
  "ELANG",
  "FOKUS",
  "GARUDA",
  "HARAPAN",
] as const;
export type TkaTryoutName = (typeof TKA_TRYOUT_NAMES)[number];

/**
 * Nama tryout yang tampil di portal — HANYA namanya
 * (ANCHOR, BERLIAN, dst.), tanpa embel-embel apa pun.
 * Judul internal di database tidak pernah ditampilkan
 * mentah-mentah ke siswa.
 */
export function tkaTryoutTitle(name: string): string {
  return name.trim().toUpperCase();
}

/**
 * Rincian komposisi tryout yang tampil di portal.
 * Kedua mata pelajaran memakai standar yang sama:
 * 10 Pilihan Ganda + 10 Benar/Salah + 10 Jawaban Ganda.
 * Parameter mapel dipertahankan agar pemanggil tidak berubah
 * bila suatu saat rincian per mapel perlu dibedakan lagi.
 */
export function tkaTryoutKomposisiRincian(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): string {
  const subject = getTkaSubject(jenjang, mapel);
  if (subject.tryoutJumlahSoal === 30) {
    return "30 soal (10 Pilihan Ganda, 10 Benar/Salah, 10 Jawaban Ganda)";
  }
  // Matematika SMA 25 soal: proporsi per bentuk soal tidak
  // ditetapkan kerangka resmi, jadi rincian tidak dikarang.
  return `${subject.tryoutJumlahSoal} soal campuran Pilihan Ganda, Benar/Salah, dan Jawaban Ganda`;
}

/** Kelompok topik = elemen/kompetensi kisi resmi jenjangnya. */
export type TkaTopicGroup = string;

/** Urutan kelompok topik per jenjang dan mata pelajaran. */
export const TKA_GROUP_ORDER: Record<
  TkaJenjang,
  Partial<Record<TkaSubject, string[]>>
> = {
  sd: {
    matematika: ["Bilangan", "Geometri, Pengukuran & Satuan", "Data"],
    "bahasa-indonesia": ["Membaca Informasi", "Membaca Sastra"],
  },
  smp: {
    matematika: [
      "Bilangan",
      "Aljabar",
      "Geometri dan Pengukuran",
      "Data dan Peluang",
    ],
    "bahasa-indonesia": ["Teks Informasi", "Teks Fiksi"],
  },
  sma: {
    matematika: [
      "Bilangan",
      "Aljabar",
      "Geometri dan Pengukuran",
      "Data dan Peluang",
      "Trigonometri",
    ],
    "bahasa-indonesia": ["Teks Informasi", "Teks Fiksi"],
    "bahasa-inggris": [
      "Descriptive Text",
      "Recount Text",
      "Narrative Text",
      "Procedure Text",
      "Analytical Exposition",
    ],
  },
};

export interface TkaExample {
  soal: string;
  langkah: string[];
  jawaban: string;
}

export interface TkaMateri {
  pendahuluan: string;
  /** Pengertian + cara, per butir. */
  inti: string[];
  contoh: TkaExample;
  mengapaPenting: string;
  ringkasan: string[];
}

export interface TkaTopic {
  /** Nomor urut di dalam mata pelajarannya (Matematika 1-23, Bahasa Indonesia 1-12). */
  nomor: number;
  slug: string;
  judul: string;
  kelompok: TkaTopicGroup;
  deskripsi: string;
  /**
   * Isi materi terstruktur. Matematika diisi di berkas ini;
   * Bahasa Indonesia sengaja kosong karena materinya dibaca
   * dari database (lihat materi-db.ts).
   */
  materi?: TkaMateri;
}

export const TKA_TOPICS_PART1: TkaTopic[] = [
  {
    nomor: 1,
    slug: "pecahan-senilai",
    judul: "Pecahan Senilai",
    kelompok: "Bilangan",
    deskripsi:
      "Mengenali pecahan-pecahan yang nilainya sama walau pembilang dan penyebutnya berbeda.",
    materi: {
      pendahuluan:
        "Satu potong kue yang sama bisa ditulis 1/2, 2/4, atau 3/6. Pecahan-pecahan itu disebut pecahan senilai: nilainya sama, tulisannya berbeda.",
      inti: [
        "Pecahan senilai diperoleh dengan mengalikan atau membagi pembilang dan penyebut dengan bilangan yang sama (bukan nol). Contoh: 1/2 = 2/4 = 3/6 = 4/8.",
        "Untuk memeriksa apakah dua pecahan senilai, kalikan silang: a/b senilai c/d bila a × d = b × c. Contoh: 2/3 dan 4/6 senilai karena 2 × 6 = 3 × 4 = 12.",
        "Menyederhanakan pecahan berarti membagi pembilang dan penyebut dengan FPB-nya sampai tidak bisa dibagi lagi. Contoh: 6/8 = 3/4.",
      ],
      contoh: {
        soal: "Pecahan yang senilai dengan 3/5 adalah …",
        langkah: [
          "Kalikan pembilang dan penyebut dengan bilangan yang sama, misalnya 2.",
          "3 × 2 = 6 dan 5 × 2 = 10, jadi 3/5 = 6/10.",
          "Periksa dengan kali silang: 3 × 10 = 30 dan 5 × 6 = 30. Sama, jadi senilai.",
        ],
        jawaban: "6/10 (juga benar: 9/15, 12/20, dan kelipatannya)",
      },
      mengapaPenting:
        "Pecahan senilai adalah kunci menyamakan penyebut sebelum menjumlah atau mengurangkan pecahan, dan dasar memahami persen serta perbandingan.",
      ringkasan: [
        "Kalikan/bagi pembilang dan penyebut dengan bilangan yang sama untuk mendapat pecahan senilai.",
        "Cek kesenilaian dengan perkalian silang: a × d = b × c.",
        "Sederhanakan pecahan dengan membagi pembilang dan penyebut dengan FPB-nya.",
      ],
    },
  },
  {
    nomor: 2,
    slug: "perbandingan-dan-pengurutan-bilangan-pecahan",
    judul: "Perbandingan dan Pengurutan Bilangan Pecahan",
    kelompok: "Bilangan",
    deskripsi:
      "Membandingkan dan mengurutkan pecahan dari yang terkecil sampai terbesar.",
    materi: {
      pendahuluan:
        "Siapa yang mendapat kue lebih besar: yang mendapat 2/3 atau 3/4? Untuk menjawabnya, pecahan harus dibandingkan dengan penyebut yang sama.",
      inti: [
        "Bila penyebut sama, pecahan dengan pembilang lebih besar nilainya lebih besar. Contoh: 5/8 > 3/8.",
        "Bila penyebut berbeda, samakan dulu penyebutnya dengan KPK penyebut, atau kalikan silang. Contoh: 2/3 dan 3/4 → 8/12 dan 9/12, jadi 2/3 < 3/4.",
        "Untuk mengurutkan, samakan semua penyebut, lalu urutkan pembilangnya. Pecahan campuran dan desimal diubah dulu ke pecahan biasa bila perlu.",
      ],
      contoh: {
        soal: "Urutkan 1/2, 2/3, dan 3/5 dari yang terkecil.",
        langkah: [
          "KPK dari 2, 3, dan 5 adalah 30.",
          "1/2 = 15/30, 2/3 = 20/30, 3/5 = 18/30.",
          "Urutkan pembilang: 15 < 18 < 20.",
        ],
        jawaban: "1/2, 3/5, 2/3",
      },
      mengapaPenting:
        "Membandingkan pecahan dipakai setiap hari: membandingkan harga diskon, takaran resep, dan bagian dari keseluruhan.",
      ringkasan: [
        "Penyebut sama: bandingkan pembilangnya.",
        "Penyebut berbeda: samakan penyebut (KPK) atau kalikan silang.",
        "Mengurutkan: samakan penyebut semua pecahan, lalu urutkan pembilang.",
      ],
    },
  },
  {
    nomor: 3,
    slug: "relasi-berbagai-bentuk-pecahan",
    judul: "Relasi Berbagai Bentuk Pecahan",
    kelompok: "Bilangan",
    deskripsi:
      "Menghubungkan pecahan biasa, pecahan campuran, desimal, dan persen.",
    materi: {
      pendahuluan:
        "1/2, 0,5, dan 50% adalah tiga tulisan untuk nilai yang sama. Menguasai perubahan bentuk pecahan membuat soal campuran jadi mudah.",
      inti: [
        "Pecahan biasa ke desimal: bagi pembilang dengan penyebut. Contoh: 3/4 = 0,75.",
        "Desimal ke persen: kalikan 100 (geser koma dua langkah ke kanan). Contoh: 0,75 = 75%. Persen ke pecahan: bagi 100 lalu sederhanakan. Contoh: 25% = 25/100 = 1/4.",
        "Pecahan campuran ke pecahan biasa: kalikan penyebut dengan bilangan bulat, tambah pembilang. Contoh: 2 1/3 = 7/3. Sebaliknya, bagi pembilang dengan penyebut dan sisanya jadi pembilang baru.",
      ],
      contoh: {
        soal: "Ubahlah 0,6 menjadi pecahan biasa paling sederhana dan persen.",
        langkah: [
          "0,6 = 6/10.",
          "Sederhanakan: 6/10 = 3/5.",
          "Persen: 0,6 × 100% = 60%.",
        ],
        jawaban: "3/5 dan 60%",
      },
      mengapaPenting:
        "Diskon, bunga, dan nilai ujian sering ditulis dalam persen atau desimal — semuanya berakar pada pecahan.",
      ringkasan: [
        "Pecahan ke desimal: pembilang ÷ penyebut.",
        "Desimal ke persen: × 100%; persen ke pecahan: ÷ 100 lalu sederhanakan.",
        "Campuran ke biasa: (penyebut × bulat + pembilang) / penyebut.",
      ],
    },
  },
  {
    nomor: 4,
    slug: "operasi-bilangan-cacah",
    judul: "Operasi Bilangan Cacah",
    kelompok: "Bilangan",
    deskripsi:
      "Penjumlahan, pengurangan, perkalian, dan pembagian bilangan cacah sampai ratusan ribu.",
    materi: {
      pendahuluan:
        "Bilangan cacah adalah 0, 1, 2, 3, dan seterusnya. Empat operasinya — tambah, kurang, kali, bagi — adalah bekal semua hitungan berikutnya.",
      inti: [
        "Urutan pengerjaan (bila tidak ada tanda kurung): perkalian dan pembagian dulu, baru penjumlahan dan pengurangan, dari kiri ke kanan. Tanda kurung dikerjakan paling dulu.",
        "Sifat operasi: komutatif (a + b = b + a; a × b = b × a), asosiatif (pengelompokan), dan distributif (a × (b + c) = a × b + a × c).",
        "Pembagian bersisa: 47 ÷ 5 = 9 sisa 2, artinya 47 = 5 × 9 + 2. Sisa selalu lebih kecil dari pembagi.",
      ],
      contoh: {
        soal: "Hitung 25 + 4 × 6 − 10.",
        langkah: [
          "Kerjakan perkalian dulu: 4 × 6 = 24.",
          "Soal menjadi 25 + 24 − 10.",
          "25 + 24 = 49, lalu 49 − 10 = 39.",
        ],
        jawaban: "39",
      },
      mengapaPenting:
        "Urutan operasi yang benar mencegah jawaban salah pada soal cerita bertingkat dan soal hitung campuran.",
      ringkasan: [
        "Kurung dulu, lalu kali/bagi, baru tambah/kurang, dari kiri ke kanan.",
        "Manfaatkan sifat komutatif, asosiatif, dan distributif untuk berhitung cepat.",
        "Pembagian bersisa: sisa selalu lebih kecil dari pembagi.",
      ],
    },
  },
  {
    nomor: 5,
    slug: "operasi-bilangan-pecahan",
    judul: "Operasi Bilangan Pecahan",
    kelompok: "Bilangan",
    deskripsi:
      "Menjumlah, mengurang, mengali, dan membagi pecahan serta desimal.",
    materi: {
      pendahuluan:
        "Setengah kue ditambah sepertiga kue bukan dua per lima kue. Operasi pecahan punya aturan sendiri — dan semuanya berawal dari menyamakan penyebut.",
      inti: [
        "Penjumlahan/pengurangan: samakan penyebut (KPK), lalu jumlahkan/kurangkan pembilangnya; penyebut tetap. Contoh: 1/2 + 1/3 = 3/6 + 2/6 = 5/6.",
        "Perkalian: kalikan pembilang dengan pembilang dan penyebut dengan penyebut. Contoh: 2/3 × 3/4 = 6/12 = 1/2. Sederhanakan di akhir (atau coret dulu sebelum mengalikan).",
        "Pembagian: kalikan dengan kebalikan pembagi. Contoh: 1/2 ÷ 1/4 = 1/2 × 4/1 = 2. Desimal dijumlah/dikurang dengan meluruskan tanda koma.",
      ],
      contoh: {
        soal: "Ibu memakai 3/4 kg tepung, lalu membeli lagi 1/2 kg. Berapa kg tepung Ibu sekarang?",
        langkah: [
          "Samakan penyebut: 3/4 = 3/4 dan 1/2 = 2/4.",
          "Jumlahkan pembilang: 3 + 2 = 5, penyebut tetap 4.",
          "Hasilnya 5/4 = 1 1/4 kg.",
        ],
        jawaban: "1 1/4 kg",
      },
      mengapaPenting:
        "Resep masakan, takaran obat, dan pembagian warisan semuanya memakai operasi pecahan.",
      ringkasan: [
        "Tambah/kurang pecahan: samakan penyebut dulu.",
        "Kali pecahan: pembilang × pembilang, penyebut × penyebut.",
        "Bagi pecahan: kali dengan kebalikan pembagi.",
      ],
    },
  },
  {
    nomor: 6,
    slug: "kelipatan-faktor-kpk-fpb",
    judul: "Kelipatan, Faktor, KPK, FPB",
    kelompok: "Bilangan",
    deskripsi:
      "Menentukan kelipatan dan faktor, lalu KPK dan FPB dengan faktorisasi prima.",
    materi: {
      pendahuluan:
        "Dua lampu berkedip tiap 4 dan 6 detik — kapan keduanya berkedip bersama? Jawabannya ada pada KPK. Dan membagi 12 permen dan 18 cokelat sama rata? Itu urusan FPB.",
      inti: [
        "Kelipatan suatu bilangan adalah hasil kalinya dengan 1, 2, 3, … Faktor adalah bilangan yang membagi habis bilangan itu.",
        "KPK (Kelipatan Persekutuan Terkecil): kalikan semua faktor prima, yang bersekutu diambil pangkat terbesar. Contoh: KPK 12 dan 18 = 2² × 3² = 36.",
        "FPB (Faktor Persekutuan Terbesar): kalikan faktor prima bersekutu dengan pangkat terkecil. Contoh: FPB 12 dan 18 = 2 × 3 = 6.",
      ],
      contoh: {
        soal: "Tentukan KPK dan FPB dari 8 dan 12.",
        langkah: [
          "Faktorisasi prima: 8 = 2³, 12 = 2² × 3.",
          "KPK: ambil semua faktor, pangkat terbesar: 2³ × 3 = 24.",
          "FPB: ambil faktor bersekutu, pangkat terkecil: 2² = 4.",
        ],
        jawaban: "KPK = 24, FPB = 4",
      },
      mengapaPenting:
        "KPK dipakai menyamakan penyebut dan menjadwalkan kejadian berulang; FPB dipakai membagi rata dan menyederhanakan pecahan.",
      ringkasan: [
        "KPK: semua faktor prima, pangkat terbesar.",
        "FPB: faktor bersekutu saja, pangkat terkecil.",
        "Faktorisasi prima dengan pohon faktor adalah cara paling aman.",
      ],
    },
  },
  {
    nomor: 7,
    slug: "bentuk-bangun-datar",
    judul: "Bentuk Bangun Datar",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengenali sifat-sifat segitiga, segiempat, lingkaran, dan bangun datar lainnya.",
    materi: {
      pendahuluan:
        "Atap rumah berbentuk segitiga, pintu berbentuk persegi panjang, dan roda berbentuk lingkaran. Setiap bangun datar punya sifat yang membedakannya.",
      inti: [
        "Segitiga: 3 sisi, 3 sudut, jumlah sudut 180°. Jenisnya: sama sisi, sama kaki, siku-siku, sembarang.",
        "Segiempat: persegi (4 sisi sama, 4 sudut siku-siku), persegi panjang (sisi berhadapan sama), jajargenjang, trapesium, belah ketupat, layang-layang.",
        "Lingkaran: jari-jari (pusat ke tepi), diameter (2 × jari-jari), keliling = π × diameter. Segi banyak: bangun dengan sisi lurus, misal segilima dan segienam.",
      ],
      contoh: {
        soal: "Sebuah bangun memiliki 4 sisi sama panjang dan 4 sudut siku-siku. Bangun apakah itu?",
        langkah: [
          "4 sisi sama panjang: persegi atau belah ketupat.",
          "4 sudut siku-siku: belah ketupat tidak punya sudut siku-siku.",
          "Jadi bangun itu persegi.",
        ],
        jawaban: "Persegi",
      },
      mengapaPenting:
        "Mengenali bangun datar adalah langkah pertama sebelum menghitung keliling dan luasnya.",
      ringkasan: [
        "Segitiga: jumlah sudut 180°.",
        "Persegi: 4 sisi sama + 4 sudut siku-siku; persegi panjang: sisi berhadapan sama.",
        "Lingkaran: diameter = 2 × jari-jari.",
      ],
    },
  },
  {
    nomor: 8,
    slug: "konstruksi-bangun-ruang-dan-visualisasi-spasial",
    judul: "Konstruksi Bangun Ruang dan Visualisasi Spasial",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengenali kubus, balok, prisma, limas, tabung, kerucut, bola, serta jaring-jaringnya.",
    materi: {
      pendahuluan:
        "Kardus, kaleng susu, dan tenda kemah adalah bangun ruang dalam kehidupan sehari-hari. Kita bisa membayangkan bentuknya dari berbagai sisi dan dari jaring-jaringnya.",
      inti: [
        "Kubus: 6 sisi persegi, 12 rusuk sama panjang, 8 titik sudut. Balok: 6 sisi persegi panjang, rusuk sepasang-sepasang sama.",
        "Prisma: dua sisi sejajar yang sama bentuknya (alas dan tutup). Limas: satu alas dan sisi-sisi segitiga yang bertemu di satu puncak.",
        "Tabung: 2 lingkaran + selimut persegi panjang. Kerucut: 1 lingkaran + selimut segitiga melengkung. Bola: tidak punya rusuk dan titik sudut. Jaring-jaring adalah rangkaian sisi bangun ruang bila dibuka dan dibentangkan.",
      ],
      contoh: {
        soal: "Jaring-jaring kubus terdiri atas bangun apa saja?",
        langkah: [
          "Kubus memiliki 6 sisi.",
          "Setiap sisi kubus berbentuk persegi yang sama besar.",
          "Bila dibuka, keenam persegi itu tersusun saling menempel.",
        ],
        jawaban: "6 persegi yang sama besar",
      },
      mengapaPenting:
        "Visualisasi spasial melatih imajinasi bentuk tiga dimensi — bekal menggambar teknik, merakit, dan memahami volume.",
      ringkasan: [
        "Kubus: 6 persegi; balok: 6 persegi panjang.",
        "Prisma: alas dan tutup sama; limas: sisi segitiga bertemu di puncak.",
        "Jaring-jaring: bangun ruang yang dibuka dan dibentangkan.",
      ],
    },
  },
];

export const TKA_TOPICS_PART2: TkaTopic[] = [
  {
    nomor: 9,
    slug: "panjang-benda-satuan-baku",
    judul: "Panjang Benda Satuan Baku",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengukur panjang dengan satuan baku: kilometer, meter, sentimeter, dan milimeter.",
    materi: {
      pendahuluan:
        "Panjang meja, tinggi badan, dan jarak rumah ke sekolah semuanya diukur dengan satuan baku supaya semua orang mendapat hasil yang sama.",
      inti: [
        "Satuan baku panjang: km, hm, dam, m, dm, cm, mm. Urutan dari besar ke kecil: km → hm → dam → m → dm → cm → mm.",
        "Alat ukur panjang: penggaris (benda pendek), meteran (benda sedang), dan odometer/ peta berskala (jarak jauh).",
        "Hasil pengukuran dibaca dari angka yang ditunjuk ujung benda pada alat ukur, dengan satuan yang sesuai.",
      ],
      contoh: {
        soal: "Panjang pensil 15 cm. Berapa mm panjang pensil itu?",
        langkah: [
          "1 cm = 10 mm.",
          "15 cm = 15 × 10 mm = 150 mm.",
        ],
        jawaban: "150 mm",
      },
      mengapaPenting:
        "Satuan baku membuat ukuran bisa dibandingkan dan dipakai bersama — dari menjahit baju sampai membangun rumah.",
      ringkasan: [
        "Urutan satuan: km, hm, dam, m, dm, cm, mm.",
        "Pilih alat ukur sesuai besar benda yang diukur.",
        "1 cm = 10 mm; 1 m = 100 cm.",
      ],
    },
  },
  {
    nomor: 10,
    slug: "hubungan-antar-satuan-panjang",
    judul: "Hubungan Antar-Satuan Panjang",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengubah satuan panjang: naik tangga dibagi 10, turun tangga dikali 10.",
    materi: {
      pendahuluan:
        "2 km sama dengan 2.000 m, dan 250 cm sama dengan 2,5 m. Mengubah satuan panjang mengikuti satu tangga yang sama.",
      inti: [
        "Tangga satuan panjang: km – hm – dam – m – dm – cm – mm. Setiap turun satu tangga dikali 10; setiap naik satu tangga dibagi 10.",
        "Contoh: 3 km = 3 × 10 × 10 × 10 m = 3.000 m. 450 cm = 450 ÷ 10 ÷ 10 m = 4,5 m.",
        "Untuk soal cerita, samakan dulu satuannya, baru hitung. Contoh: 2 m + 30 cm = 200 cm + 30 cm = 230 cm.",
      ],
      contoh: {
        soal: "Jarak rumah Dina ke sekolah 1,2 km. Berapa meter jarak itu?",
        langkah: [
          "1 km = 1.000 m.",
          "1,2 km = 1,2 × 1.000 m = 1.200 m.",
        ],
        jawaban: "1.200 m",
      },
      mengapaPenting:
        "Konversi satuan dipakai pada peta, resep jarak tempuh, dan soal cerita pengukuran.",
      ringkasan: [
        "Turun tangga: × 10 per tangga; naik tangga: ÷ 10 per tangga.",
        "1 km = 1.000 m; 1 m = 100 cm; 1 cm = 10 mm.",
        "Samakan satuan sebelum menjumlah atau mengurang.",
      ],
    },
  },
  {
    nomor: 11,
    slug: "volume-benda-satuan-baku",
    judul: "Volume Benda Satuan Baku",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengukur isi benda cair dan ruang dengan liter, mililiter, dan meter kubik.",
    materi: {
      pendahuluan:
        "Satu botol berisi 1 liter air, satu gelas sekitar 200 mililiter. Volume mengukur seberapa banyak ruang yang diisi suatu benda.",
      inti: [
        "Satuan volume untuk benda cair: liter (L) dan mililiter (mL); 1 L = 1.000 mL. Alat ukurnya gelas ukur atau bejana ukur.",
        "Satuan volume untuk ruang: m³, dm³, cm³. Hubungan penting: 1 dm³ = 1 liter dan 1 cm³ = 1 mililiter.",
        "Volume benda padat beraturan dihitung dari ukurannya; benda tak beraturan bisa diukur dengan memasukkan ke air dan melihat kenaikan permukaan air.",
      ],
      contoh: {
        soal: "Sebuah galon berisi 19 liter air. Berapa mililiter air dalam galon itu?",
        langkah: [
          "1 liter = 1.000 mililiter.",
          "19 liter = 19 × 1.000 mL = 19.000 mL.",
        ],
        jawaban: "19.000 mL",
      },
      mengapaPenting:
        "Volume dipakai saat memasak, mengisi bensin, dan menghitung daya tampung wadah.",
      ringkasan: [
        "1 L = 1.000 mL; 1 dm³ = 1 L; 1 cm³ = 1 mL.",
        "Cairan diukur dengan gelas/bejana ukur.",
        "Benda tak beraturan: ukur dari kenaikan air yang dipindahkan.",
      ],
    },
  },
  {
    nomor: 12,
    slug: "hubungan-antar-satuan-volume",
    judul: "Hubungan Antar-Satuan Volume",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengubah satuan volume: kubik (×/÷ 1.000) dan liter (×/÷ 10).",
    materi: {
      pendahuluan:
        "1 m³ sama dengan 1.000 dm³, tetapi 1 kL sama dengan 10 hL. Dua tangga volume yang berbeda ini sering tertukar — kenali keduanya.",
      inti: [
        "Tangga kubik: km³ – hm³ – dam³ – m³ – dm³ – cm³ – mm³. Turun satu tangga × 1.000; naik satu tangga ÷ 1.000.",
        "Tangga liter: kL – hL – daL – L – dL – cL – mL. Turun satu tangga × 10; naik satu tangga ÷ 10.",
        "Jembatan keduanya: 1 dm³ = 1 L, 1 m³ = 1.000 L, dan 1 cm³ = 1 mL.",
      ],
      contoh: {
        soal: "Sebuah bak berisi 2 m³ air. Berapa liter air dalam bak itu?",
        langkah: [
          "1 m³ = 1.000 dm³ dan 1 dm³ = 1 liter.",
          "Jadi 1 m³ = 1.000 liter.",
          "2 m³ = 2 × 1.000 liter = 2.000 liter.",
        ],
        jawaban: "2.000 liter",
      },
      mengapaPenting:
        "Konversi volume dipakai menghitung kapasitas bak, kolam, dan tangki air.",
      ringkasan: [
        "Kubik: ×/÷ 1.000 per tangga; liter: ×/÷ 10 per tangga.",
        "1 dm³ = 1 L; 1 m³ = 1.000 L; 1 cm³ = 1 mL.",
        "Samakan satuan sebelum menghitung.",
      ],
    },
  },
  {
    nomor: 13,
    slug: "berat-benda-satuan-baku",
    judul: "Berat Benda Satuan Baku",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengukur berat dengan kilogram, gram, dan satuan baku lainnya.",
    materi: {
      pendahuluan:
        "Beras ditimbang dalam kilogram, emas dalam gram. Berat benda diukur dengan timbangan dan satuan baku.",
      inti: [
        "Satuan baku berat: kg, hg, dag, g, dg, cg, mg. Urutan dari besar ke kecil: kg → hg → dag → g → dg → cg → mg.",
        "Satuan lain yang sering dipakai: ton (1 ton = 1.000 kg), kuintal (1 kuintal = 100 kg), dan ons (1 ons = 100 g).",
        "Alat ukur berat: timbangan duduk, timbangan digital, timbangan gantung, dan neraca.",
      ],
      contoh: {
        soal: "Berat sebuah semangka 2 kg 500 g. Berapa gram berat semangka itu?",
        langkah: [
          "2 kg = 2.000 g.",
          "2.000 g + 500 g = 2.500 g.",
        ],
        jawaban: "2.500 g",
      },
      mengapaPenting:
        "Berat dipakai saat berbelanja, mengirim barang, dan menakar bahan masakan.",
      ringkasan: [
        "Urutan satuan: kg, hg, dag, g, dg, cg, mg.",
        "1 ton = 1.000 kg; 1 kuintal = 100 kg; 1 ons = 100 g.",
        "1 kg = 1.000 g.",
      ],
    },
  },
  {
    nomor: 14,
    slug: "hubungan-antar-satuan-berat",
    judul: "Hubungan Antar-Satuan Berat",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengubah satuan berat: naik tangga dibagi 10, turun tangga dikali 10.",
    materi: {
      pendahuluan:
        "3 kg sama dengan 3.000 g, dan 750 g sama dengan 7,5 ons. Tangga satuan berat bekerja seperti tangga panjang.",
      inti: [
        "Tangga satuan berat: kg – hg – dag – g – dg – cg – mg. Turun satu tangga × 10; naik satu tangga ÷ 10.",
        "Contoh: 4 hg = 400 g (turun 2 tangga: × 100). 2.500 mg = 2,5 g (naik 3 tangga: ÷ 1.000).",
        "Untuk soal cerita, samakan dulu satuannya, baru hitung. Contoh: 1 kg + 250 g = 1.000 g + 250 g = 1.250 g.",
      ],
      contoh: {
        soal: "Ibu membeli gula 2 kg dan kopi 500 g. Berapa gram seluruh belanjaan Ibu?",
        langkah: [
          "2 kg = 2.000 g.",
          "2.000 g + 500 g = 2.500 g.",
        ],
        jawaban: "2.500 g",
      },
      mengapaPenting:
        "Konversi berat dipakai pada label kemasan, resep, dan pengiriman barang.",
      ringkasan: [
        "Turun tangga: × 10 per tangga; naik tangga: ÷ 10 per tangga.",
        "1 kg = 1.000 g; 1 ons = 100 g; 1 kuintal = 100 kg.",
        "Samakan satuan sebelum menjumlah atau mengurang.",
      ],
    },
  },
  {
    nomor: 15,
    slug: "waktu",
    judul: "Waktu",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Membaca jam, menentukan lama kegiatan, dan memahami satuan waktu.",
    materi: {
      pendahuluan:
        "Pelajaran dimulai pukul 07.00 dan berakhir pukul 07.35 — berapa lama pelajaran itu? Menghitung waktu adalah keterampilan sehari-hari.",
      inti: [
        "Satuan waktu: 1 jam = 60 menit, 1 menit = 60 detik. 1 hari = 24 jam, 1 minggu = 7 hari, 1 bulan = 28–31 hari, 1 tahun = 12 bulan = 365 hari (366 pada tahun kabisat).",
        "Lama kegiatan = waktu selesai − waktu mulai. Contoh: 07.00 sampai 07.35 = 35 menit.",
        "Jam 24 jam: pukul 13.00 sama dengan pukul 1 siang. Untuk menghitung melewati tengah malam, tambah 24 jam pada waktu selesai.",
      ],
      contoh: {
        soal: "Ayah berangkat pukul 06.45 dan tiba pukul 07.30. Berapa lama perjalanan Ayah?",
        langkah: [
          "Dari 06.45 ke 07.00 = 15 menit.",
          "Dari 07.00 ke 07.30 = 30 menit.",
          "15 + 30 = 45 menit.",
        ],
        jawaban: "45 menit",
      },
      mengapaPenting:
        "Menghitung waktu dipakai mengatur jadwal, lama perjalanan, dan durasi kegiatan.",
      ringkasan: [
        "1 jam = 60 menit; 1 menit = 60 detik.",
        "Lama = waktu selesai − waktu mulai.",
        "Pukul 13.00 = pukul 1 siang.",
      ],
    },
  },
  {
    nomor: 16,
    slug: "hubungan-antar-satuan-waktu",
    judul: "Hubungan Antar-Satuan Waktu",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengubah satuan waktu: jam, menit, detik, hari, minggu, bulan, dan tahun.",
    materi: {
      pendahuluan:
        "2 jam sama dengan 120 menit, dan 90 detik sama dengan 1,5 menit. Satuan waktu tidak memakai kelipatan 10 — hafalkan pasangannya.",
      inti: [
        "Pasangan penting: 1 jam = 60 menit, 1 menit = 60 detik, jadi 1 jam = 3.600 detik.",
        "1 minggu = 7 hari, 1 bulan ≈ 30 hari (28–31 hari), 1 tahun = 12 bulan, 1 abad = 100 tahun, 1 windu = 8 tahun.",
        "Mengubah satuan: jam ke menit × 60, menit ke detik × 60, sebaliknya ÷ 60. Contoh: 2,5 jam = 150 menit.",
      ],
      contoh: {
        soal: "Sebuah film berdurasi 135 menit. Berapa jam berapa menit durasi film itu?",
        langkah: [
          "1 jam = 60 menit.",
          "135 ÷ 60 = 2 sisa 15.",
          "Jadi 135 menit = 2 jam 15 menit.",
        ],
        jawaban: "2 jam 15 menit",
      },
      mengapaPenting:
        "Konversi waktu dipakai membaca jadwal, menghitung durasi, dan membandingkan kecepatan.",
      ringkasan: [
        "1 jam = 60 menit = 3.600 detik.",
        "1 minggu = 7 hari; 1 tahun = 12 bulan.",
        "Jam ke menit × 60; menit ke jam ÷ 60.",
      ],
    },
  },
];

export const TKA_TOPICS_PART3: TkaTopic[] = [
  {
    nomor: 17,
    slug: "laju-perubahan-kecepatan",
    judul: "Laju Perubahan (Kecepatan)",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Menghitung kecepatan, jarak, dan waktu dengan segitiga jarak–kecepatan–waktu.",
    materi: {
      pendahuluan:
        "Sepeda motor melaju 60 km dalam 1 jam — kecepatannya 60 km/jam. Kecepatan menghubungkan jarak dan waktu.",
      inti: [
        "Kecepatan = jarak ÷ waktu. Jarak = kecepatan × waktu. Waktu = jarak ÷ kecepatan. Ingat segitiganya: jarak di atas, kecepatan dan waktu di bawah.",
        "Satuan kecepatan: km/jam, m/menit, m/detik. Mengubah km/jam ke m/detik: kalikan 1.000 lalu bagi 3.600 (atau bagi 3,6).",
        "Debit air memakai rumus yang sama: debit = volume ÷ waktu, misalnya liter per detik.",
      ],
      contoh: {
        soal: "Sebuah bus menempuh 180 km dalam 3 jam. Berapa kecepatan bus itu?",
        langkah: [
          "Kecepatan = jarak ÷ waktu.",
          "180 km ÷ 3 jam = 60 km/jam.",
        ],
        jawaban: "60 km/jam",
      },
      mengapaPenting:
        "Kecepatan dipakai memperkirakan waktu tiba, membaca spidometer, dan menghitung debit air.",
      ringkasan: [
        "Kecepatan = jarak ÷ waktu; jarak = kecepatan × waktu; waktu = jarak ÷ kecepatan.",
        "km/jam ke m/detik: bagi 3,6.",
        "Debit = volume ÷ waktu.",
      ],
    },
  },
  {
    nomor: 18,
    slug: "keliling-dan-luas-bangun-datar",
    judul: "Keliling dan Luas Bangun Datar",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Menghitung keliling dan luas persegi, persegi panjang, segitiga, jajargenjang, trapesium, dan lingkaran.",
    materi: {
      pendahuluan:
        "Pagar mengelilingi kebun (keliling), rumput menutupi kebun (luas). Dua ukuran yang berbeda — jangan tertukar rumusnya.",
      inti: [
        "Keliling = jumlah panjang semua sisi. Persegi: 4 × sisi. Persegi panjang: 2 × (panjang + lebar). Lingkaran: π × diameter.",
        "Luas persegi = sisi × sisi. Luas persegi panjang = panjang × lebar. Luas segitiga = 1/2 × alas × tinggi. Luas jajargenjang = alas × tinggi.",
        "Luas trapesium = 1/2 × (jumlah sisi sejajar) × tinggi. Luas lingkaran = π × jari-jari². Luas belah ketupat = 1/2 × diagonal1 × diagonal2.",
      ],
      contoh: {
        soal: "Sebuah persegi panjang berukuran panjang 12 cm dan lebar 5 cm. Berapa keliling dan luasnya?",
        langkah: [
          "Keliling = 2 × (12 + 5) = 2 × 17 = 34 cm.",
          "Luas = 12 × 5 = 60 cm².",
        ],
        jawaban: "Keliling 34 cm, luas 60 cm²",
      },
      mengapaPenting:
        "Keliling dan luas dipakai menghitung pagar, cat dinding, keramik lantai, dan kain.",
      ringkasan: [
        "Keliling: jumlahkan semua sisi.",
        "Segitiga: 1/2 × alas × tinggi; trapesium: 1/2 × jumlah sisi sejajar × tinggi.",
        "Lingkaran: keliling = π × d; luas = π × r².",
      ],
    },
  },
  {
    nomor: 19,
    slug: "volume-bangun-ruang",
    judul: "Volume Bangun Ruang",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Menghitung volume kubus, balok, prisma, limas, tabung, kerucut, dan bola.",
    materi: {
      pendahuluan:
        "Berapa liter air yang muat dalam bak mandi? Volume bangun ruang menjawabnya: isi ruang di dalam bangun itu.",
      inti: [
        "Volume kubus = sisi³. Volume balok = panjang × lebar × tinggi. Keduanya = luas alas × tinggi.",
        "Volume prisma = luas alas × tinggi. Volume limas = 1/3 × luas alas × tinggi.",
        "Volume tabung = π × r² × tinggi. Volume kerucut = 1/3 × π × r² × tinggi. Volume bola = 4/3 × π × r³.",
      ],
      contoh: {
        soal: "Sebuah balok berukuran 10 cm × 6 cm × 4 cm. Berapa volumenya?",
        langkah: [
          "Volume balok = panjang × lebar × tinggi.",
          "10 × 6 × 4 = 240.",
        ],
        jawaban: "240 cm³",
      },
      mengapaPenting:
        "Volume dipakai menghitung isi bak, kardus, kaleng, dan tandon air.",
      ringkasan: [
        "Kubus: s³; balok: p × l × t.",
        "Prisma: luas alas × tinggi; limas: 1/3 × luas alas × tinggi.",
        "Tabung: πr²t; kerucut: 1/3 πr²t; bola: 4/3 πr³.",
      ],
    },
  },
  {
    nomor: 20,
    slug: "besar-sudut",
    judul: "Besar Sudut",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Mengenal jenis sudut dan mengukur besar sudut dengan busur derajat.",
    materi: {
      pendahuluan:
        "Sudut siku-siku tegak lurus 90°, sudut lurus 180°, dan putaran penuh 360°. Mengukur sudut memakai busur derajat.",
      inti: [
        "Jenis sudut: lancip (kurang dari 90°), siku-siku (tepat 90°), tumpul (antara 90° dan 180°), lurus (tepat 180°), refleks (antara 180° dan 360°).",
        "Jumlah sudut dalam segitiga = 180°. Jumlah sudut dalam segiempat = 360°. Sudut berpelurus (membentuk garis lurus) jumlahnya 180°; sudut berpenyiku jumlahnya 90°.",
        "Mengukur dengan busur: letakkan titik pusat busur pada titik sudut, garis 0° pada salah satu kaki sudut, baca angka pada kaki sudut yang lain.",
      ],
      contoh: {
        soal: "Dua sudut berpelurus: sudut pertama 65°. Berapa besar sudut kedua?",
        langkah: [
          "Sudut berpelurus jumlahnya 180°.",
          "180° − 65° = 115°.",
        ],
        jawaban: "115° (sudut tumpul)",
      },
      mengapaPenting:
        "Sudut dipakai pada arah mata angin, kemiringan atap, dan jarum jam.",
      ringkasan: [
        "Lancip < 90°; siku-siku = 90°; tumpul 90°–180°; lurus = 180°.",
        "Segitiga: 180°; segiempat: 360°.",
        "Berpelurus: 180°; berpenyiku: 90°.",
      ],
    },
  },
  {
    nomor: 21,
    slug: "penaksiran-ukuran",
    judul: "Penaksiran Ukuran",
    kelompok: "Geometri, Pengukuran & Satuan",
    deskripsi:
      "Menaksir panjang, berat, volume, dan hasil hitung dengan pembulatan yang masuk akal.",
    materi: {
      pendahuluan:
        "Tinggi pintu sekitar 2 meter, berat sekantong beras sekitar 5 kg. Menaksir berarti memperkirakan ukuran tanpa mengukur persis.",
      inti: [
        "Taksiran memakai acuan yang dikenal: tinggi badan, jengkal tangan, langkah kaki, atau benda sehari-hari (penggaris 30 cm, botol 1 liter).",
        "Menaksir hasil hitung: bulatkan dulu bilangannya ke puluhan/ratusan terdekat, baru hitung. Contoh: 48 × 21 ≈ 50 × 20 = 1.000.",
        "Pembulatan: angka 5 atau lebih dibulatkan ke atas, kurang dari 5 dibulatkan ke bawah. Contoh: 47 dibulatkan ke puluhan terdekat menjadi 50.",
      ],
      contoh: {
        soal: "Taksirlah hasil 297 + 512.",
        langkah: [
          "Bulatkan ke ratusan terdekat: 297 ≈ 300, 512 ≈ 500.",
          "300 + 500 = 800.",
        ],
        jawaban: "Sekitar 800 (hasil persisnya 809)",
      },
      mengapaPenting:
        "Taksiran membantu memeriksa apakah jawaban hitungan masuk akal dan memperkirakan kebutuhan sehari-hari.",
      ringkasan: [
        "Gunakan acuan benda yang dikenal untuk menaksir ukuran.",
        "Bulatkan dulu, baru hitung untuk menaksir hasil.",
        "5 ke atas dibulatkan naik; kurang dari 5 dibulatkan turun.",
      ],
    },
  },
  {
    nomor: 22,
    slug: "penyajian-data",
    judul: "Penyajian Data",
    kelompok: "Data",
    deskripsi:
      "Menyajikan data dalam tabel, diagram batang, diagram garis, diagram lingkaran, dan piktogram.",
    materi: {
      pendahuluan:
        "Nilai ulangan 30 siswa lebih mudah dibaca dalam diagram batang daripada daftar panjang. Data yang disajikan dengan baik bercerita sendiri.",
      inti: [
        "Tabel: data disusun dalam baris dan kolom dengan judul yang jelas. Diagram batang: panjang batang menunjukkan banyaknya data; cocok membandingkan antarkelompok.",
        "Diagram garis: menunjukkan perubahan dari waktu ke waktu, misalnya suhu tiap jam. Diagram lingkaran: menunjukkan bagian dari keseluruhan dalam persen atau derajat.",
        "Piktogram: satu gambar mewakili sejumlah data tertentu (misalnya 1 gambar = 5 siswa). Selalu baca keterangan gambarnya.",
      ],
      contoh: {
        soal: "Dalam diagram batang, batang Senin tingginya 10 dan batang Selasa tingginya 15. Berapa selisih pengunjung Senin dan Selasa?",
        langkah: [
          "Baca tinggi batang Senin: 10 pengunjung.",
          "Baca tinggi batang Selasa: 15 pengunjung.",
          "Selisih: 15 − 10 = 5.",
        ],
        jawaban: "5 pengunjung",
      },
      mengapaPenting:
        "Diagram dipakai di koran, laporan, dan dasbor — membaca data adalah keterampilan warga digital.",
      ringkasan: [
        "Batang: membandingkan kelompok; garis: perubahan waktu.",
        "Lingkaran: bagian dari keseluruhan.",
        "Piktogram: perhatikan nilai satu gambar.",
      ],
    },
  },
  {
    nomor: 23,
    slug: "pengambilan-informasi-dan-penggunaan-data",
    judul: "Pengambilan Informasi dan Penggunaan Data",
    kelompok: "Data",
    deskripsi:
      "Membaca data, menghitung rata-rata, median, modus, dan mengambil keputusan dari data.",
    materi: {
      pendahuluan:
        "Dari data nilai kelas, kita bisa tahu nilai rata-rata, nilai yang paling sering muncul, dan nilai tengahnya. Data membantu mengambil keputusan.",
      inti: [
        "Rata-rata (mean): jumlah semua data ÷ banyaknya data. Contoh: nilai 6, 7, 8, 9 → (6+7+8+9) ÷ 4 = 7,5.",
        "Median: nilai tengah setelah data diurutkan. Modus: nilai yang paling sering muncul.",
        "Mengambil informasi: baca judul, sumbu, dan keterangan diagram; bandingkan bagian-bagiannya; tarik kesimpulan yang didukung angka, bukan tebakan.",
      ],
      contoh: {
        soal: "Nilai kuis Dito: 70, 80, 80, 90, 80. Tentukan rata-rata, median, dan modusnya.",
        langkah: [
          "Jumlah: 70 + 80 + 80 + 90 + 80 = 400. Rata-rata: 400 ÷ 5 = 80.",
          "Urutkan: 70, 80, 80, 80, 90. Nilai tengah (ke-3): 80.",
          "Nilai paling sering muncul: 80 (tiga kali).",
        ],
        jawaban: "Rata-rata 80, median 80, modus 80",
      },
      mengapaPenting:
        "Rata-rata, median, dan modus dipakai menilai hasil belajar, survei, dan laporan apa pun yang berbasis data.",
      ringkasan: [
        "Mean: jumlah ÷ banyak data.",
        "Median: nilai tengah setelah diurutkan.",
        "Modus: nilai yang paling sering muncul.",
      ],
    },
  },
];

// ============================================================
// Skema soal latihan TKA — SELARAS PR #128 (migrasi
// 20261211070000_jenis_soal_kompleks_tka.sql, SATU skema database).
// CATATAN TAHAP 2: soal revisi komposisi tersimpan DATAR di
// database (kolom question_type/level/statements/
// correct_answers masih kosong — generator SQL hanya mengisi
// question_text, options, correct_answer, explanation).
// Jenis soal diturunkan dari isi baris, lihat
// `turunkanJenisSoalLatihan` / `fromDbLatihanQuestion` di
// bawah. Bila suatu hari kolom-kolom itu diisi (mis. lewat
// Bank Soal), nilai tersimpan yang kompleks DIPERCAYA dan
// penurunan tidak dipakai.
// Skema lama pra-#128 (nama kolom berbeda) DIHAPUS —
// diganti kolom #128 di bawah ini:
//   question_type: "pilihan_ganda" | "kompleks_benar_salah"
//                  | "kompleks_jawaban_ganda"
//   level: 1-5, indicator: teks, statements: jsonb,
//   correct_answers: jsonb, correct_answer: kunci kanonis.
//   - Pilihan Ganda: correct_answer = "A" (huruf opsi).
//   - Benar/Salah: statements tepat 3 [{id:"1",text}],
//     correct_answers = ["Benar","Salah","Benar"] sejajar
//     statements; correct_answer kanonis "B,S,B".
//   - Jawaban Ganda: correct_answers = ["A","C"] (himpunan);
//     correct_answer kanonis "A,C".
// ============================================================

export type TkaQuestionType =
  | "pilihan_ganda"
  | "kompleks_benar_salah"
  | "kompleks_jawaban_ganda";

export interface TkaOption {
  id: string;
  text: string;
}

export interface TkaStatement {
  id: string;
  text: string;
}

export interface TkaQuestion {
  id: string;
  /**
   * 1-5, menanjak di dalam satu set latihan. Tingkat latihan
   * (Mudah/Sedang/Sukar) memetakannya: Mudah = level 1-2,
   * Sedang = level 3, Sukar = level 4-5 (lihat
   * `tkaLevelUntukLevel`).
   */
  level: 1 | 2 | 3 | 4 | 5;
  question_type: TkaQuestionType;
  indicator: string;
  text: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  /** Pilihan ganda & jawaban ganda (id huruf A-D). */
  options?: TkaOption[];
  /** Kunci kanonis: PG "A"; Benar/Salah "B,S,B"; Jawaban Ganda "A,C". */
  correct_answer: string;
  /** Kunci terstruktur #128. Benar/Salah: ["Benar","Salah","Benar"]
      sejajar `statements`. Jawaban Ganda: ["A","C"] (himpunan).
      null/undefined untuk Pilihan Ganda. */
  correct_answers?: string[] | null;
  /** Benar/Salah: tepat 3 pernyataan. */
  statements?: TkaStatement[];
  explanation: string;
}

/** Baris tabel `questions` (skema #128, sudah live). */
export interface DbQuestionRow {
  id: string;
  question_text: string;
  options: unknown;
  correct_answer: string | null;
  correct_answers?: unknown;
  explanation: string | null;
  image_url: string | null;
  image_alt?: string | null;
  question_type?: string | null;
  level?: number | null;
  indicator?: string | null;
  statements?: unknown;
}

/**
 * Memetakan satu baris `questions` (skema #128) ke `TkaQuestion`.
 * question_type yang tidak dikenal jatuh ke "pilihan_ganda".
 * Opsi dipertahankan apa adanya (id huruf A-D dari database).
 */
export function fromDbQuestion(row: DbQuestionRow): TkaQuestion {
  const rawOptions = row.options;
  const parsed: unknown =
    typeof rawOptions === "string" ? safeJsonParse(rawOptions) : rawOptions;
  const options: TkaOption[] = Array.isArray(parsed)
    ? parsed
        .map((item, index) => {
          if (typeof item === "string") return { id: String.fromCharCode(65 + index), text: item };
          if (item && typeof item === "object") {
            const o = item as { id?: unknown; text?: unknown };
            return {
              id: typeof o.id === "string" ? o.id : String.fromCharCode(65 + index),
              text: typeof o.text === "string" ? o.text : String(o.text ?? ""),
            };
          }
          return { id: String.fromCharCode(65 + index), text: String(item ?? "") };
        })
        .filter((o) => o.text !== "")
    : [];
  const rawStatements = row.statements;
  const parsedStatements: unknown =
    typeof rawStatements === "string" ? safeJsonParse(rawStatements) : rawStatements;
  const statements: TkaStatement[] = Array.isArray(parsedStatements)
    ? parsedStatements.map((item, index) => {
        if (item && typeof item === "object") {
          const st = item as { id?: unknown; text?: unknown };
          return {
            id: typeof st.id === "string" ? st.id : String(index + 1),
            text: typeof st.text === "string" ? st.text : String(st.text ?? ""),
          };
        }
        return { id: String(index + 1), text: String(item ?? "") };
      })
    : [];
  const rawKeys = row.correct_answers;
  const parsedKeys: unknown =
    typeof rawKeys === "string" ? safeJsonParse(rawKeys) : rawKeys;
  const correct_answers: string[] | null = Array.isArray(parsedKeys)
    ? parsedKeys.map((k) => String(k))
    : null;
  const question_type: TkaQuestionType =
    row.question_type === "kompleks_benar_salah" ||
    row.question_type === "kompleks_jawaban_ganda"
      ? row.question_type
      : "pilihan_ganda";
  return {
    id: String(row.id),
    level: row.level === 2 || row.level === 3 || row.level === 4 || row.level === 5 ? row.level : 1,
    question_type,
    indicator: row.indicator ?? "Memahami konsep",
    text: row.question_text,
    imageUrl: row.image_url,
    imageAlt: row.image_alt ?? null,
    options,
    correct_answer: (row.correct_answer ?? "").trim().toUpperCase(),
    correct_answers,
    statements: statements.length > 0 ? statements : undefined,
    explanation: row.explanation ?? "",
  };
}

// ------------------------------------------------------------
// Penurunan jenis soal latihan dari baris `questions` yang
// tersimpan DATAR (revisi komposisi 2026-12-11).
//
// Bentuk datar yang dipakai generator SQL tim materi:
// - Pilihan Ganda: 4 opsi biasa, kunci 1 huruf ("B").
// - Benar/Salah: teks soal memuat 3 pernyataan bernomor
//   "(1) ...", "(2) ...", "(3) ..."; keempat opsi adalah
//   kombinasi nilai, mis. "(1) Benar, (2) Salah, (3) Benar",
//   kunci 1 huruf menunjuk kombinasi yang benar.
// - Jawaban Ganda: 4 opsi biasa, kunci 2–3 huruf ("A, C").
// Aturan penurunan (urutan penting):
// 1. Kolom question_type yang sudah terisi kompleks
//    DIPERCAYA (soal dari Bank Soal / impor yang benar).
// 2. Kunci mengandung koma → Jawaban Ganda.
// 3. Semua opsi berbentuk kombinasi Benar/Salah → Benar/Salah.
// 4. Selain itu → Pilihan Ganda.
// Pembuktian: penurunan ini dicocokkan dengan JSON sumber
// tim materi untuk seluruh 1.575 soal latihan di database:
// 0 selisih jenis, 0 gagal urai pernyataan, 0 kunci ganda
// yang tidak 2–3 huruf unik A–D.
// ------------------------------------------------------------

/** Pola satu opsi kombinasi Benar/Salah: "(1) Benar, (2) Salah, (3) Benar". */
const KOMBINASI_BENAR_SALAH =
  /^\(\d+\)\s+(Benar|Salah)(,\s*\(\d+\)\s+(Benar|Salah))*$/;

/** Baris pernyataan di dalam teks soal: "(1) ..." / "(2) ..." / "(3) ...". */
const BARIS_PERNYATAAN = /^\((\d+)\)\s+(.+)$/;

/** Menurunkan jenis soal dari satu baris `questions` datar. */
export function turunkanJenisSoalLatihan(row: DbQuestionRow): TkaQuestionType {
  const tersimpan = row.question_type;
  if (
    tersimpan === "kompleks_benar_salah" ||
    tersimpan === "kompleks_jawaban_ganda"
  ) {
    return tersimpan;
  }
  const kunci = (row.correct_answer ?? "").trim();
  if (kunci.includes(",")) return "kompleks_jawaban_ganda";
  const opsi = fromDbQuestion(row).options ?? [];
  if (
    opsi.length > 0 &&
    opsi.every((o) => KOMBINASI_BENAR_SALAH.test(o.text.trim()))
  ) {
    return "kompleks_benar_salah";
  }
  return "pilihan_ganda";
}

/**
 * Memetakan satu baris `questions` ke `TkaQuestion` yang utuh
 * untuk komponen kuis. Metadata kompleks yang sudah tersimpan
 * lengkap (question_type + level + statements/correct_answers)
 * DIPERCAYA apa adanya — itu keadaan sesudah backfill Tahap 2.
 * Baris datar lama diturunkan jenisnya dari isi baris, dan
 * `levelSet` (batas bawah tingkat set: Mudah = 1, Sedang = 3,
 * Sukar = 4) menjadi level cadangannya. Bila uraian
 * Benar/Salah datar gagal (pernyataan tidak ditemukan / kunci
 * tidak sejajar), soal dikembalikan sebagai Pilihan Ganda apa
 * adanya supaya setnya gagal validasi 5/5/5 dan TIDAK tampil
 * sebagai kuis — bukan tampil dengan format yang rusak.
 */
export function fromDbLatihanQuestion(
  row: DbQuestionRow,
  levelSet: 1 | 2 | 3 | 4 | 5
): TkaQuestion {
  const dasar = fromDbQuestion(row);
  const levelTersimpan =
    row.level === 1 || row.level === 2 || row.level === 3 || row.level === 4 || row.level === 5
      ? row.level
      : levelSet;
  const jenis = turunkanJenisSoalLatihan(row);
  if (jenis === "pilihan_ganda") {
    return { ...dasar, question_type: jenis, level: levelTersimpan };
  }
  if (jenis === "kompleks_jawaban_ganda") {
    const kunciTersimpan = (dasar.correct_answers ?? [])
      .map((huruf) => huruf.trim().toUpperCase())
      .filter((huruf) => huruf !== "");
    const kunci =
      kunciTersimpan.length >= 2
        ? kunciTersimpan
        : (row.correct_answer ?? "")
            .split(",")
            .map((huruf) => huruf.trim().toUpperCase())
            .filter((huruf) => huruf !== "");
    return {
      ...dasar,
      question_type: jenis,
      correct_answers: kunci,
      correct_answer: kunci.join(","),
      level: levelTersimpan,
    };
  }
  // Benar/Salah dengan metadata lengkap: pernyataan + kunci
  // terstruktur sudah tersimpan; teks soal tetap memuat baris
  // pernyataan, jadi baris akhir itu dibuang dari teks tampil
  // agar pernyataan tidak tampil dua kali.
  if (
    row.question_type === "kompleks_benar_salah" &&
    (dasar.statements?.length ?? 0) === 3 &&
    (dasar.correct_answers?.length ?? 0) === 3
  ) {
    const baris = (row.question_text ?? "").split("\n");
    let akhir = baris.length;
    while (akhir > 0 && BARIS_PERNYATAAN.test(baris[akhir - 1].trim())) {
      akhir -= 1;
    }
    const teksIntro = baris.slice(0, akhir).join("\n").trim();
    return {
      ...dasar,
      question_type: "kompleks_benar_salah",
      text: teksIntro || dasar.text,
      level: levelTersimpan,
    };
  }
  // Benar/Salah datar: pernyataan adalah baris-baris akhir teks soal.
  const baris = (row.question_text ?? "").split("\n");
  const pernyataan: TkaStatement[] = [];
  for (let i = baris.length - 1; i >= 0; i--) {
    const cocok = BARIS_PERNYATAAN.exec(baris[i].trim());
    if (!cocok) break;
    pernyataan.unshift({ id: cocok[1], text: cocok[2].trim() });
  }
  const opsiBenar = (dasar.options ?? []).find(
    (o) => o.id === dasar.correct_answer
  );
  const nilai: string[] = (opsiBenar?.text.match(/\(\d+\)\s+(Benar|Salah)/g) ?? []).map(
    (cocok) => (cocok.includes("Benar") ? "Benar" : "Salah")
  );
  if (pernyataan.length === 0 || nilai.length !== pernyataan.length) {
    return { ...dasar, question_type: "pilihan_ganda", level: levelTersimpan };
  }
  const teksIntro = baris
    .slice(0, baris.length - pernyataan.length)
    .join("\n")
    .trim();
  return {
    ...dasar,
    question_type: "kompleks_benar_salah",
    text: teksIntro || dasar.text,
    statements: pernyataan,
    correct_answers: nilai,
    correct_answer: nilai.map((v) => (v === "Benar" ? "B" : "S")).join(","),
    level: levelTersimpan,
  };
}

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

// Gabungan 23 topik Matematika (urutan nomor 1-23).
export const TKA_TOPICS: TkaTopic[] = [
  ...TKA_TOPICS_PART1,
  ...TKA_TOPICS_PART2,
  ...TKA_TOPICS_PART3,
];

// ============================================================
// ============================================================
// Topik Bahasa Indonesia — 12 topik mengikuti set soal di
// database (B01–B12, judul = judul teksnya; lihat
// `tka-revisi-komposisi/bahasa-indonesia/README.md`).
// B01–B06 Membaca Informasi, B07–B12 Membaca Sastra —
// kisi TKA hanya membaca, tanpa kelompok menulis.
// Latihan tiap topik: 3 level × 15 soal 5/5/5 dari database.
// Materi tiap topik dibaca dari pelajaran kursus TKA Bahasa
// Indonesia di database (materi-db.ts); topik di sini sengaja
// tanpa `materi` terstruktur. JANGAN mengarang materi BI di
// berkas ini.
// ============================================================
export const TKA_TOPIK_BAHASA_INDONESIA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "b01-sampah-plastik-di-laut",
    judul: "Sampah Plastik di Laut",
    kelompok: "Membaca Informasi",
    deskripsi: "Membaca teks informasi tentang sampah plastik di laut: arti kata, ide pokok, dan fakta.",
  },
  {
    nomor: 2,
    slug: "b02-hutan-paru-paru-dunia",
    judul: "Hutan, Paru-Paru Dunia",
    kelompok: "Membaca Informasi",
    deskripsi: "Membaca teks informasi tentang hutan: ide pokok dan ikhtisar.",
  },
  {
    nomor: 3,
    slug: "b03-gunung-bromo",
    judul: "Gunung Bromo",
    kelompok: "Membaca Informasi",
    deskripsi: "Membaca teks informasi tentang Gunung Bromo: membedakan fakta dan opini.",
  },
  {
    nomor: 4,
    slug: "b04-proses-terjadinya-hujan",
    judul: "Proses Terjadinya Hujan",
    kelompok: "Membaca Informasi",
    deskripsi: "Membaca teks informasi tentang proses terjadinya hujan: gagasan pendukung dan hubungan antarparagraf.",
  },
  {
    nomor: 5,
    slug: "b05-berita-hoaks-di-internet",
    judul: "Berita Hoaks di Internet",
    kelompok: "Membaca Informasi",
    deskripsi: "Membaca teks informasi tentang berita hoaks: kesesuaian informasi dan sikap kritis.",
  },
  {
    nomor: 6,
    slug: "b06-tumbuhan-langka-di-kebun-raya",
    judul: "Tumbuhan Langka di Kebun Raya",
    kelompok: "Membaca Informasi",
    deskripsi: "Membaca teks informasi tentang tumbuhan langka: makna ungkapan dan kata khusus.",
  },
  {
    nomor: 7,
    slug: "b07-dompet-yang-hilang",
    judul: "Dompet yang Hilang",
    kelompok: "Membaca Sastra",
    deskripsi: "Membaca cerita tentang dompet yang hilang: tokoh dan watak.",
  },
  {
    nomor: 8,
    slug: "b08-lomba-layang-layang",
    judul: "Lomba Layang-Layang",
    kelompok: "Membaca Sastra",
    deskripsi: "Membaca cerita lomba layang-layang: peristiwa, urutan, dan alur.",
  },
  {
    nomor: 9,
    slug: "b09-si-kancil-dan-perangkap-pemburu",
    judul: "Si Kancil dan Perangkap Pemburu",
    kelompok: "Membaca Sastra",
    deskripsi: "Membaca cerita Si Kancil: amanat dan nilai.",
  },
  {
    nomor: 10,
    slug: "b10-anak-gembala-yang-suka-berbohong",
    judul: "Anak Gembala yang Suka Berbohong",
    kelompok: "Membaca Sastra",
    deskripsi: "Membaca cerita anak gembala: perubahan tokoh dan latar.",
  },
  {
    nomor: 11,
    slug: "b11-sungai-di-desaku",
    judul: "Sungai di Desaku",
    kelompok: "Membaca Sastra",
    deskripsi: "Membaca puisi tentang sungai di desa: suasana, majas, dan respons.",
  },
  {
    nomor: 12,
    slug: "b12-raden-ajeng-kartini",
    judul: "Raden Ajeng Kartini",
    kelompok: "Membaca Sastra",
    deskripsi: "Membaca biografi Raden Ajeng Kartini: tokoh, peristiwa, dan nilai.",
  },
];

/** Daftar topik satu mata pelajaran pada satu jenjang. */
export function getTkaTopics(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): TkaTopic[] {
  if (jenjang === "smp") {
    return mapel === "bahasa-indonesia"
      ? TKA_TOPIK_SMP_BAHASA_INDONESIA
      : TKA_TOPIK_SMP_MATEMATIKA;
  }
  if (jenjang === "sma") {
    if (mapel === "bahasa-indonesia") return TKA_TOPIK_SMA_BAHASA_INDONESIA;
    if (mapel === "bahasa-inggris") return TKA_TOPIK_SMA_BAHASA_INGGRIS;
    return TKA_TOPIK_SMA_MATEMATIKA;
  }
  return mapel === "bahasa-indonesia" ? TKA_TOPIK_BAHASA_INDONESIA : TKA_TOPICS;
}

export interface StatistikTka {
  jumlahTopik: number;
  jumlahSetLatihan: number;
  jumlahTryout: number;
}

/**
 * Statistik satu mata pelajaran — SELALU dihitung dari data
 * topik di berkas ini, jangan pernah ditulis sebagai angka
 * tetap di UI/deskripsi.
 */
export function hitungStatistikTka(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): StatistikTka {
  const jumlahTopik = getTkaTopics(jenjang, mapel).length;
  return {
    jumlahTopik,
    jumlahSetLatihan: jumlahTopik * TKA_LEVELS_LATIHAN.length,
    jumlahTryout: TKA_JUMLAH_TRYOUT,
  };
}

/** Statistik seluruh portal pada satu jenjang. */
export function hitungStatistikPortalTka(jenjang: TkaJenjang): StatistikTka {
  return getTkaSubjects(jenjang)
    .map((s) => hitungStatistikTka(jenjang, s.id))
    .reduce(
      (total, s) => ({
        jumlahTopik: total.jumlahTopik + s.jumlahTopik,
        jumlahSetLatihan: total.jumlahSetLatihan + s.jumlahSetLatihan,
        jumlahTryout: total.jumlahTryout + s.jumlahTryout,
      }),
      { jumlahTopik: 0, jumlahSetLatihan: 0, jumlahTryout: 0 }
    );
}

export function getTkaTopic(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  slug: string
): TkaTopic | undefined {
  return getTkaTopics(jenjang, mapel).find((t) => t.slug === slug);
}

export function getTkaTopicByNomor(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  nomor: number
): TkaTopic | undefined {
  return getTkaTopics(jenjang, mapel).find((t) => t.nomor === nomor);
}

/** Topik berikutnya untuk tombol "Lanjut ke Materi berikutnya". */
export function getNextTkaTopic(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  slug: string
): TkaTopic | undefined {
  const topics = getTkaTopics(jenjang, mapel);
  const current = topics.find((t) => t.slug === slug);
  if (!current) return undefined;
  const last = topics[topics.length - 1].nomor;
  return getTkaTopicByNomor(
    jenjang,
    mapel,
    current.nomor === last ? 1 : current.nomor + 1
  );
}

// ------------------------------------------------------------
// Validasi komposisi soal (revisi 2026-12-11). Dipakai halaman
// latihan (set 15 soal 5/5/5) dan halaman tryout (tryout 30
// soal 10/10/10, 75 menit). Set yang komposisinya salah TIDAK
// ditampilkan sebagai latihan — halaman menampilkan status
// "sedang disiapkan" beserta rincian kekurangannya.
// ------------------------------------------------------------

export interface KomposisiSoal {
  total: number;
  perJenis: Record<TkaQuestionType, number>;
}

export function hitungKomposisiSoal(questions: TkaQuestion[]): KomposisiSoal {
  const perJenis: Record<TkaQuestionType, number> = {
    pilihan_ganda: 0,
    kompleks_benar_salah: 0,
    kompleks_jawaban_ganda: 0,
  };
  for (const q of questions) {
    perJenis[q.question_type] += 1;
  }
  return { total: questions.length, perJenis };
}

export interface HasilValidasiKomposisi {
  ok: boolean;
  counts: KomposisiSoal;
  expectedTotal: number;
  expected: Record<TkaQuestionType, number>;
  /** Rincian kekurangan, mis. "Pilihan Ganda: ada 4, seharusnya 5". */
  errors: string[];
}

const JENIS_LABEL: Record<TkaQuestionType, string> = {
  pilihan_ganda: "Pilihan Ganda",
  kompleks_benar_salah: "Benar/Salah",
  kompleks_jawaban_ganda: "Jawaban Ganda",
};

export function validasiKomposisiSoal(
  questions: TkaQuestion[],
  expectedTotal: number,
  expected: Record<TkaQuestionType, number>
): HasilValidasiKomposisi {
  const counts = hitungKomposisiSoal(questions);
  const errors: string[] = [];
  if (counts.total !== expectedTotal) {
    errors.push(`Jumlah soal: ada ${counts.total}, seharusnya ${expectedTotal}`);
  }
  (Object.keys(expected) as TkaQuestionType[]).forEach((jenis) => {
    if (counts.perJenis[jenis] !== expected[jenis]) {
      errors.push(
        `${JENIS_LABEL[jenis]}: ada ${counts.perJenis[jenis]}, seharusnya ${expected[jenis]}`
      );
    }
  });
  return { ok: errors.length === 0, counts, expectedTotal, expected, errors };
}

/** Validasi satu set latihan: 15 soal, 5 PG + 5 Benar/Salah + 5 Jawaban Ganda. */
export function validasiKomposisiLatihan(questions: TkaQuestion[]): HasilValidasiKomposisi {
  return validasiKomposisiSoal(questions, LATIHAN_JUMLAH_SOAL, LATIHAN_KOMPOSISI);
}

export interface HasilValidasiTryout {
  ok: boolean;
  /** Rincian ketidaksesuaian tryout terhadap standar 30 soal / 75 menit. */
  issues: string[];
  /**
   * true bila ada bukti POSITIF ketidaksesuaian (durasi terisi
   * tapi bukan 75, atau jumlah soal terisi tapi bukan 30) —
   * tryout jangan dibuka sampai admin memperbaikinya.
   * Nilai yang masih kosong (0) hanya dilaporkan sebagai
   * kekurangan, tidak memblokir: kolom hitung tryout bisa
   * belum terisi walau soalnya sudah benar.
   */
  blokir: boolean;
}

/**
 * Validasi satu tryout dari baris `exam_packages`:
 * 30 soal dan durasi 75 menit. `questionCount`/`durationMinutes`
 * 0 berarti nilai belum tercatat di tryout (bukan 0 soal /
 * 0 menit) — dilaporkan sebagai kekurangan, bukan pemblokir.
 */
export function validasiTryoutPackage(
  pkg: {
    questionCount: number;
    durationMinutes: number;
  },
  jenjang: TkaJenjang = "sd",
  mapel: TkaSubject = "matematika"
): HasilValidasiTryout {
  const subject = getTkaSubject(jenjang, mapel);
  const targetSoal = subject.tryoutJumlahSoal;
  const targetDurasi = subject.tryoutDurasiMenit;
  const issues: string[] = [];
  let blokir = false;
  if (pkg.questionCount === 0) {
    issues.push("Jumlah soal belum tercatat di tryout ini");
  } else if (pkg.questionCount !== targetSoal) {
    issues.push(
      `Jumlah soal: ada ${pkg.questionCount}, seharusnya ${targetSoal}`
    );
    blokir = true;
  }
  if (pkg.durationMinutes === 0) {
    issues.push("Durasi tryout belum diatur di tryout ini");
  } else if (pkg.durationMinutes !== targetDurasi) {
    issues.push(
      `Durasi: ${pkg.durationMinutes} menit, seharusnya ${targetDurasi} menit`
    );
    blokir = true;
  }
  return { ok: issues.length === 0, issues, blokir };
}

// ------------------------------------------------------------
// Jalur (path) portal TKA — berbasis jenjang + mata pelajaran:
// /dashboard/tka/:jenjang/:mapel, lalu
// .../materi/:topik, .../latihan/:topik[/:level],
// .../tryout[/:tryout]. Rute lama tanpa jenjang
// (/dashboard/tka/:mapel, /materi/:mapel/:topik, dst.)
// di-redirect ke jenjang SD di src/routes/index.tsx.
// ------------------------------------------------------------

export function tkaJenjangPath(jenjang: TkaJenjang): string {
  return `/dashboard/tka/${jenjang}`;
}

export function tkaPortalPath(jenjang: TkaJenjang, mapel: TkaSubject): string {
  return `/dashboard/tka/${jenjang}/${mapel}`;
}

export function tkaMateriPath(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  slug: string
): string {
  return `/dashboard/tka/${jenjang}/${mapel}/materi/${slug}`;
}

/** Latihan tanpa level = halaman pemilih level (Mudah/Sedang/Sukar). */
export function tkaLatihanPath(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  slug: string
): string {
  return `/dashboard/tka/${jenjang}/${mapel}/latihan/${slug}`;
}

export function tkaLatihanLevelPath(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  slug: string,
  level: TkaLevelLatihan
): string {
  return `/dashboard/tka/${jenjang}/${mapel}/latihan/${slug}/${level}`;
}

export function tkaTryoutListPath(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): string {
  return `/dashboard/tka/${jenjang}/${mapel}/tryout`;
}

export function tkaTryoutDetailPath(
  jenjang: TkaJenjang,
  mapel: TkaSubject,
  name: string
): string {
  return `/dashboard/tka/${jenjang}/${mapel}/tryout/${name.toLowerCase()}`;
}
