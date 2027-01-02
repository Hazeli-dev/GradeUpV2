/**
 * Data terpusat etalase "Buku Latihan Digital".
 *
 * Beranda hanya menampilkan buku unggulan (field `featured: true`,
 * saat ini 3 buku) dengan tombol "Lihat semua buku" menuju halaman
 * khusus `/buku`, yang menampilkan seluruh buku di array ini.
 *
 * CARA MENAMBAH BUKU BARU (cukup 2 langkah):
 * 1. Tambahkan satu entri baru ke array `digitalWorkbooks` di bawah,
 *    pada posisi urutan tampil yang diinginkan di halaman `/buku`.
 *    Buku baru otomatis tampil di halaman `/buku`; tambahkan
 *    `featured: true` hanya bila buku itu juga harus tampil sebagai
 *    unggulan di beranda (jaga jumlah unggulan tetap sedikit).
 * 2. Simpan sampulnya sebagai file base64 di
 *    `scripts/buku-<nama>.webp.base64.txt` (gambar produk Lynk.id
 *    dioptimalkan 512x512 WebP ringan, lalu di-encode base64).
 *    Skrip build `scripts/generate-buku-covers.mjs` menemukan semua
 *    file `scripts/buku-*.webp.base64.txt` secara otomatis dan
 *    menghasilkannya ke `public/buku/`, jadi skrip tidak perlu diubah.
 *    Isi field `cover` dengan nama file hasil akhirnya saja,
 *    contoh: "buku-contoh-baru.webp".
 *
 * Field yang diturunkan otomatis di komponen (tidak perlu diisi):
 * harga tampil ("Gratis" bila price 0), badge promo/gratis, chip
 * bonus Premium (hanya buku dengan `premiumBonus: true`), teks tombol, dan alt sampul.
 */

export interface DigitalWorkbook {
  /** Judul buku sesuai judul produk di Lynk.id. */
  title: string;
  /** Keterangan singkat: jenjang dan isi, contoh "Kelas 4–6 SD • 600 soal". */
  detail: string;
  /** Deskripsi satu-dua kalimat. */
  description: string;
  /** Nama file sampul di /buku/, contoh "buku-siap-tka-sd-2027.webp". */
  cover: string;
  /** Harga jual dalam rupiah; 0 berarti gratis. */
  price: number;
  /** Harga normal sebelum promo (dicoret), bila ada. */
  normalPrice?: number;
  /**
   * Teks harga tampil pengganti angka, untuk produk bayar
   * seikhlasnya, contoh "Bayar seikhlasnya mulai Rp20.000".
   * `price` tetap diisi nominal minimumnya agar kartu terbaca
   * berbayar (bukan Gratis); jangan isi `normalPrice`.
   */
  priceLabel?: string;
  /** Tautan produk di Lynk.id. */
  url: string;
  /** Tampil sebagai buku unggulan di beranda (selain di halaman /buku). */
  featured?: boolean;
  /**
   * Label "Bonus Premium 1 bulan" di kartu. Default TIDAK tampil;
   * set `true` HANYA sesudah pesan terima kasih produk ini di toko
   * terverifikasi memuat kode bonus + petunjuk penukarannya, agar
   * website tidak menjanjikan bonus yang belum terkirim. Produk
   * baru dan produk yang belum diaudit tidak diberi flag ini.
   */
  premiumBonus?: boolean;
}

export const digitalWorkbooks: DigitalWorkbook[] = [
  {
    title:
      "Siap TKA SD 2027 — Matematika & Bahasa Indonesia: Program 12 Minggu",
    detail: "Kelas 6 SD/MI • Program 12 minggu",
    description:
      "Program latihan terarah 12 minggu untuk persiapan Tes Kemampuan Akademik (TKA) SD, mencakup Matematika dan Bahasa Indonesia.",
    cover: "buku-siap-tka-sd-2027.webp",
    price: 49000,
    normalPrice: 89000,
    url: "https://lynk.id/gradeupstudio/o5xnwpx2m9le",
    premiumBonus: true,
    featured: true,
  },
  {
    title:
      "Siap TKA SMP 2027 — Matematika & Bahasa Indonesia: Program 12 Minggu",
    detail: "Kelas 9 SMP/MTs • 420 soal • Program 12 minggu",
    description:
      "Program latihan terarah 12 minggu untuk persiapan Tes Kemampuan Akademik (TKA) SMP, mencakup Matematika dan Bahasa Indonesia lengkap dengan simulasi.",
    cover: "buku-siap-tka-smp-2027.webp",
    price: 59000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/9qgl6dk7dgjp",
    premiumBonus: true,
  },
  {
    title:
      "TKA Quest — Aplikasi Tryout TKA SD Offline 80 Paket 2.400 Soal + Pembahasan (Bayar Seikhlasnya)",
    detail: "Kelas 6 SD • Tryout offline • 80 paket • 2.400 soal",
    description:
      "Aplikasi tryout TKA SD yang berjalan offline: 80 paket berisi 2.400 soal plus pembahasan (40 paket latihan dan 40 paket ujian terpisah, masing-masing 20 Matematika dan 20 Bahasa Indonesia, 30 soal per paket), dengan tab Tryout, Materi, Kisi-kisi, Survei Karakter, Rekap Guru, dan Cetak Soal unduhan Word/PDF. Bayar seikhlasnya mulai Rp20.000, anjuran Rp49.000.",
    cover: "buku-tka-quest-sd.webp",
    price: 20000,
    priceLabel: "Bayar seikhlasnya mulai Rp20.000",
    url: "https://lynk.id/gradeupstudio/j3xrkpy88y7v",
  },
  {
    title:
      "TKA SMP Quest — Aplikasi Tryout TKA SMP Offline 80 Paket 2.400 Soal + Pembahasan (Bayar Seikhlasnya)",
    detail: "Kelas 9 SMP • Tryout offline • 80 paket • 2.400 soal",
    description:
      "Aplikasi tryout TKA SMP kelas 9 yang berjalan offline: 80 paket berisi 2.400 soal plus pembahasan (40 paket latihan dan 40 paket ujian terpisah, masing-masing 20 Matematika dan 20 Bahasa Indonesia, 30 soal per paket), dengan tab Tryout, Materi, Kisi-kisi, Survei Karakter, Rekap Guru, dan Cetak Soal unduhan Word/PDF. Bayar seikhlasnya mulai Rp20.000, anjuran Rp49.000.",
    cover: "buku-tka-quest-smp.webp",
    price: 20000,
    priceLabel: "Bayar seikhlasnya mulai Rp20.000",
    url: "https://lynk.id/gradeupstudio/mkx250grvw3m",
  },
  {
    title: "Bank Soal TKA Matematika Kelas 6 SD/MI — 360 Soal + Pembahasan",
    detail: "Kelas 6 SD/MI • TKA Matematika • 97 halaman • 360 soal",
    description:
      "Bank soal TKA Matematika kelas 6 SD/MI berisi 360 soal plus pembahasan dalam 97 halaman, mencakup bilangan, geometri, dan data, siap cetak A4 untuk latihan persiapan TKA.",
    cover: "buku-bank-soal-tka-matematika-kelas-6-sd.webp",
    price: 15000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/o26q33x113md",
  },
  {
    title: "Paket Lengkap TKA SD + Bundle Matematika 600 Soal — Hemat Rp15.000",
    detail: "Kelas 6 SD • TKA + Bundle Matematika 600 soal",
    description: "Paket lengkap persiapan TKA SD digabung Bundle Worksheet Matematika 600 soal dalam satu pembelian, hemat Rp15.000 dibanding membeli terpisah.",
    cover: "buku-paket-lengkap-tka-sd.webp",
    price: 89000,
    normalPrice: 104000,
    url: "https://lynk.id/gradeupstudio/4wexgxwgr0jy",
  },
  {
    title: "Rangkuman Materi Lengkap Kelas 1 SD Semester 1 & 2 Plus Latihan Soal",
    detail: "Kelas 1 SD • 126 halaman • 52 bab • 676 soal berkunci",
    description: "Rangkuman materi lengkap per bab Kurikulum Merdeka kelas 1 SD semester 1 dan 2 plus latihan soal (6 mapel + 2 fondasi), 126 halaman, 52 bab, dan 676 soal berkunci, berilustrasi dan siap cetak.",
    cover: "buku-rangkuman-materi-lengkap-kelas-1-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/rvk6e2zy9nnd",
    premiumBonus: true,
  },
  {
    title: "Rangkuman Materi Lengkap Kelas 2 SD Semester 1 & 2 Plus Latihan Soal",
    detail: "Kelas 2 SD • 145 halaman • 55 bab • 715 soal berkunci",
    description: "Rangkuman materi lengkap per bab Kurikulum Merdeka kelas 2 SD semester 1 dan 2 plus latihan soal (6 mapel + 2 fondasi), 145 halaman, 55 bab, dan 715 soal berkunci, berilustrasi dan siap cetak.",
    cover: "buku-rangkuman-materi-lengkap-kelas-2-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/rgk8q45kmxye",
    premiumBonus: true,
  },
  {
    title: "Rangkuman Materi Lengkap Kelas 3 SD Semester 1 & 2 Plus Latihan Soal",
    detail: "Kelas 3 SD • 152 halaman • 56 bab • 728 soal berkunci",
    description: "Rangkuman materi lengkap per bab Kurikulum Merdeka kelas 3 SD semester 1 dan 2 plus latihan soal (8 mapel resmi termasuk IPAS dan Bahasa Inggris), 152 halaman, 56 bab, dan 728 soal berkunci, berilustrasi dan siap cetak.",
    cover: "buku-rangkuman-materi-lengkap-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/eg7kpl697o8d",
    premiumBonus: true,
  },
  {
    title: "Rangkuman Materi Lengkap Kelas 4 SD Semester 1 & 2 Plus Latihan Soal",
    detail: "Kelas 4 SD • 152 halaman • 58 bab • 754 soal berkunci",
    description: "Rangkuman materi lengkap per bab Kurikulum Merdeka kelas 4 SD semester 1 dan 2 plus latihan soal (8 mapel), 152 halaman, 58 bab, dan 754 soal berkunci, berilustrasi dan siap cetak.",
    cover: "buku-rangkuman-materi-lengkap-kelas-4-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/54empen0ox24",
    premiumBonus: true,
  },
  {
    title: "Rangkuman Materi Lengkap Kelas 5 SD Semester 1 & 2 + Bahasa Jawa & PJOK",
    detail: "Kelas 5 SD • 233 halaman • 87 bab • 1.131 soal berkunci",
    description: "Rangkuman materi lengkap per bab Kurikulum Merdeka kelas 5 SD semester 1 dan 2, termasuk Bahasa Jawa dan PJOK, 233 halaman, 87 bab, dan 1.131 soal berkunci, berilustrasi dan siap cetak.",
    cover: "buku-rangkuman-materi-lengkap-kelas-5-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/znxz2x29j14e",
    premiumBonus: true,
  },
  {
    title: "Rangkuman Materi Lengkap Kelas 6 SD Semester 1 & 2 Plus Latihan Soal",
    detail: "Kelas 6 SD • 170 halaman • 62 bab • 806 soal berkunci",
    description: "Rangkuman materi lengkap per bab Kurikulum Merdeka kelas 6 SD semester 1 dan 2 plus latihan soal (persiapan akhir SD), 170 halaman, 62 bab, dan 806 soal berkunci, berilustrasi dan siap cetak.",
    cover: "buku-rangkuman-materi-lengkap-kelas-6-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/9dkwoklkgwqe",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Matematika Kelas 1–6 SD Semester 1 dan 2 (6 PDF • 471 Halaman • 2.238 Butir Soal)",
    detail: "Kelas 1–6 SD • 6 PDF • 471 halaman • 2.238 butir soal",
    description: "Bundel LKPD Matematika kelas 1–6 SD semester 1 dan 2 dalam 6 PDF, berisi 2.238 butir soal dalam 471 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-lkpd-matematika-kelas-1-6-sd.webp",
    price: 79000,
    normalPrice: 149000,
    url: "https://lynk.id/gradeupstudio/r6kv5n1d6465",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Bahasa Indonesia Kelas 1–6 SD Semester 1 dan 2 (6 PDF • 463 Halaman • 1.378 Butir)",
    detail: "Kelas 1–6 SD • 6 PDF • 463 halaman • 1.378 butir soal",
    description: "Bundel LKPD Bahasa Indonesia kelas 1–6 SD semester 1 dan 2 dalam 6 PDF, berisi 1.378 butir soal dalam 463 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-lkpd-bahasa-indonesia-kelas-1-6-sd.webp",
    price: 79000,
    normalPrice: 149000,
    url: "https://lynk.id/gradeupstudio/98k4q22o2gvr",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD IPAS Kelas 3–6 SD Semester 1 dan 2 (4 PDF • 311 Halaman • 1.011 Butir Soal)",
    detail: "Kelas 3–6 SD • 4 PDF • 311 halaman • 1.011 butir soal",
    description: "Bundel LKPD IPAS kelas 3–6 SD semester 1 dan 2 dalam 4 PDF, berisi 1.011 butir soal dalam 311 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-lkpd-ipas-kelas-3-6-sd.webp",
    price: 59000,
    normalPrice: 119000,
    url: "https://lynk.id/gradeupstudio/pox6vqojqr5y",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 1–6 SD — Bundel LKPD per Mapel",
    detail: "Kelas 1–6 SD • Bundel LKPD Pendidikan Pancasila",
    description: "Bundel LKPD Pendidikan Pancasila kelas 1–6 SD semester 1 dan 2 dalam satu paket per mata pelajaran, siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-1-6-sd.webp",
    price: 79000,
    normalPrice: 156000,
    url: "https://lynk.id/gradeupstudio/17eqn2nqo2y1",
  },
  {
    title: "LKPD Seni Rupa Kelas 1–6 SD — Bundel LKPD per Mapel",
    detail: "Kelas 1–6 SD • Bundel LKPD Seni Rupa",
    description: "Bundel LKPD Seni Rupa kelas 1–6 SD semester 1 dan 2 dalam satu paket per mata pelajaran, siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-seni-rupa-kelas-1-6-sd.webp",
    price: 79000,
    normalPrice: 156000,
    url: "https://lynk.id/gradeupstudio/jgxdj236rzw0",
  },
  {
    title: "LKPD PJOK Kelas 1–6 SD — Bundel LKPD per Mapel",
    detail: "Kelas 1–6 SD • Bundel LKPD PJOK",
    description: "Bundel LKPD PJOK kelas 1–6 SD semester 1 dan 2 dalam satu paket per mata pelajaran, siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pjok-kelas-1-6-sd.webp",
    price: 79000,
    normalPrice: 156000,
    url: "https://lynk.id/gradeupstudio/2per82n227re",
  },
  {
    title: "Bundel Hemat LKPD Semua Mapel Kelas 1 SD — Semester 1 dan 2",
    detail: "Kelas 1 SD • Semua mapel • Semester 1 dan 2",
    description: "Bundel hemat LKPD semua mata pelajaran kelas 1 SD semester 1 dan 2 dalam satu paket lengkap yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-hemat-lkpd-semua-mapel-kelas-1-sd.webp",
    price: 79000,
    normalPrice: 176000,
    url: "https://lynk.id/gradeupstudio/mvx86pgmg7z0",
  },
  {
    title: "Bundel Hemat LKPD Semua Mapel Kelas 2 SD — 8 Buku Utuh",
    detail: "Kelas 2 SD • Semua mapel • 8 buku utuh",
    description: "Bundel hemat 8 buku LKPD utuh semua mata pelajaran kelas 2 SD dalam satu paket lengkap yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-hemat-lkpd-semua-mapel-kelas-2-sd.webp",
    price: 79000,
    normalPrice: 176000,
    url: "https://lynk.id/gradeupstudio/86ex0k1dgx5x",
  },
  {
    title: "Bundel Hemat Semua Mapel Kelas 3 SD — Hemat Rp111.000",
    detail: "Kelas 3 SD • Semua mapel • Semester 1 dan 2",
    description: "Bundel hemat LKPD semua mata pelajaran kelas 3 SD semester 1 dan 2 dalam satu paket, hemat Rp111.000 dibanding membeli satuan.",
    cover: "buku-bundel-lkpd-3-mapel-inti-kelas-3-sd.webp",
    price: 89000,
    normalPrice: 200000,
    url: "https://lynk.id/gradeupstudio/x2xl1qmyevw4",
  },
  {
    title: "Bundel Hemat LKPD Semua Mapel Kelas 4 SD — Hemat Rp133.000",
    detail: "Kelas 4 SD • Semua mapel • Semester 1 dan 2",
    description: "Bundel hemat LKPD semua mata pelajaran kelas 4 SD semester 1 dan 2 dalam satu paket, hemat Rp133.000 dibanding membeli satuan.",
    cover: "buku-bundel-lkpd-3-mapel-inti-kelas-4-sd.webp",
    price: 99000,
    normalPrice: 232000,
    url: "https://lynk.id/gradeupstudio/85ed6vvoyxv6",
  },
  {
    title: "Bundel Hemat LKPD Semua Mapel Kelas 5 SD — Semester 1 dan 2",
    detail: "Kelas 5 SD • Semua mapel • Semester 1 dan 2",
    description: "Bundel hemat LKPD semua mata pelajaran kelas 5 SD semester 1 dan 2 dalam satu paket lengkap yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-lkpd-3-mapel-inti-kelas-5-sd.webp",
    price: 109000,
    normalPrice: 261000,
    url: "https://lynk.id/gradeupstudio/31enp360koge",
  },
  {
    title: "Bundel Hemat Semua Mapel Kelas 6 SD — 9 Buku LKPD Utuh",
    detail: "Kelas 6 SD • Semua mapel • 9 buku LKPD utuh",
    description: "Bundel hemat 9 buku LKPD utuh semua mata pelajaran kelas 6 SD dalam satu paket lengkap yang siap dicetak dan dikerjakan.",
    cover: "buku-bundel-lkpd-3-mapel-inti-kelas-6-sd.webp",
    price: 109000,
    normalPrice: 261000,
    url: "https://lynk.id/gradeupstudio/46ezvykx80gd",
  },
  {
    title: "Bundel LKPD Semua Mapel Kelas 1 SD — Semester 2 (8 Buku, 294 Halaman)",
    detail: "Kelas 1 SD • Semua mapel • Semester 2 • 8 buku • 294 halaman • ±950 butir",
    description:
      "Bundel LKPD semua mata pelajaran kelas 1 SD khusus Semester 2 (termasuk Koding & AI): 8 buku, 294 halaman, sekitar 950 butir latihan. Bab Semester 2 tiap mapel ditutup Asesmen Akhir Semester, kunci jawaban guru di belakang tiap file, Kurikulum Merdeka, siap cetak.",
    cover: "buku-bundel-lkpd-semua-mapel-kelas-1-sd-semester-2.webp",
    price: 25000,
    normalPrice: 89000,
    url: "https://lynk.id/gradeupstudio/wvx6qmz7qyqd",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Semua Mapel Kelas 2 SD — Semester 2 (8 Buku, 297 Halaman)",
    detail: "Kelas 2 SD • Semua mapel • Semester 2 • 8 buku • 297 halaman • ±1.080 butir",
    description:
      "Bundel LKPD semua mata pelajaran kelas 2 SD khusus Semester 2 (termasuk Koding & AI): 8 buku, 297 halaman, sekitar 1.080 butir latihan. Bab Semester 2 tiap mapel ditutup Asesmen Akhir Semester, kunci jawaban guru di belakang tiap file, Kurikulum Merdeka, siap cetak.",
    cover: "buku-bundel-lkpd-semua-mapel-kelas-2-sd-semester-2.webp",
    price: 25000,
    normalPrice: 89000,
    url: "https://lynk.id/gradeupstudio/woxwyp4650jy",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Semua Mapel Kelas 3 SD — Semester 2 (8 Buku, 325 Halaman)",
    detail: "Kelas 3 SD • Semua mapel • Semester 2 • 8 buku • 325 halaman • ±1.245 butir",
    description:
      "Bundel LKPD semua mata pelajaran kelas 3 SD khusus Semester 2 (termasuk IPAS): 8 buku, 325 halaman, sekitar 1.245 butir latihan. Bab Semester 2 tiap mapel ditutup Asesmen Akhir Semester, kunci jawaban guru di belakang tiap file, Kurikulum Merdeka, siap cetak.",
    cover: "buku-bundel-lkpd-semua-mapel-kelas-3-sd-semester-2.webp",
    price: 28000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/74enrk24qzmd",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Semua Mapel Kelas 4 SD — Semester 2 (8 Buku, 338 Halaman)",
    detail: "Kelas 4 SD • Semua mapel • Semester 2 • 8 buku • 338 halaman • ±1.249 butir",
    description:
      "Bundel LKPD semua mata pelajaran kelas 4 SD khusus Semester 2 (termasuk IPAS): 8 buku, 338 halaman, sekitar 1.249 butir latihan. Bab Semester 2 tiap mapel ditutup Asesmen Akhir Semester, kunci jawaban guru di belakang tiap file, Kurikulum Merdeka, siap cetak.",
    cover: "buku-bundel-lkpd-semua-mapel-kelas-4-sd-semester-2.webp",
    price: 30000,
    normalPrice: 119000,
    url: "https://lynk.id/gradeupstudio/w2xwpe6kw7yy",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Semua Mapel Kelas 5 SD — Semester 2 (9 Buku, 401 Halaman)",
    detail: "Kelas 5 SD • Semua mapel • Semester 2 • 9 buku • 401 halaman • ±1.400 butir",
    description:
      "Bundel LKPD semua mata pelajaran kelas 5 SD khusus Semester 2 (termasuk IPAS dan Koding & AI): 9 buku, 401 halaman, sekitar 1.400 butir latihan. Bab Semester 2 tiap mapel ditutup Asesmen Akhir Semester, kunci jawaban guru di belakang tiap file, Kurikulum Merdeka, siap cetak.",
    cover: "buku-bundel-lkpd-semua-mapel-kelas-5-sd-semester-2.webp",
    price: 35000,
    normalPrice: 129000,
    url: "https://lynk.id/gradeupstudio/vdx6z75wer6d",
    premiumBonus: true,
  },
  {
    title: "Bundel LKPD Semua Mapel Kelas 6 SD — Semester 2 (9 Buku, 405 Halaman)",
    detail: "Kelas 6 SD • Semua mapel • Semester 2 • 9 buku • 405 halaman • ±1.297 butir",
    description:
      "Bundel LKPD semua mata pelajaran kelas 6 SD khusus Semester 2 (termasuk IPAS dan Koding & AI): 9 buku, 405 halaman, sekitar 1.297 butir latihan. Bab Semester 2 tiap mapel ditutup Asesmen Akhir Semester, kunci jawaban guru di belakang tiap file, Kurikulum Merdeka, siap cetak.",
    cover: "buku-bundel-lkpd-semua-mapel-kelas-6-sd-semester-2.webp",
    price: 35000,
    normalPrice: 129000,
    url: "https://lynk.id/gradeupstudio/g2j5mqm9en7v",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar PAI SD Kelas 1–6 Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (218 Berkas)",
    detail: "Perangkat Guru • Kelas 1–6 SD • 2026/2027 • 218 berkas",
    description:
      "Paket perangkat ajar Pendidikan Agama Islam kelas 1–6 SD dengan pendekatan Pembelajaran Mendalam tahun pelajaran 2026/2027: 218 berkas Word, Excel, dan PDF siap edit, termasuk Buku Materi 250 halaman, siap membantu guru menyiapkan pembelajaran.",
    cover: "buku-paket-perangkat-ajar-pai-sd.webp",
    price: 39000,
    normalPrice: 179000,
    url: "https://lynk.id/gradeupstudio/r5kex9njjegg",
    premiumBonus: true,
  },
  {
    title:
      "30 Hari Anak Berani dan Percaya Diri — LKPD Karakter Anak SD Usia 6–12 Tahun (34 Halaman)",
    detail: "Karakter & Buku Cerita • Usia 6–12 tahun • 34 halaman",
    description:
      "Anak pemalu, takut tampil, atau mudah menyerah? 30 misi kecil harian 10–15 menit untuk melatih keberanian dan rasa percaya diri anak usia 6–12 tahun, lengkap dengan refleksi anak, catatan orang tua, peta perjalanan, dan sertifikat. PDF A4 34 halaman, siap cetak.",
    cover: "buku-30-hari-anak-berani-percaya-diri.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/9nk31j5v04kj",
    premiumBonus: true,
  },
  {
    title: "30 Hari Anak Fokus Belajar – LKPD Usia 6–12 Tahun (34 Halaman PDF)",
    detail: "Karakter & Buku Cerita • Anak SD usia 6–12 tahun • 34 halaman",
    description:
      "Anak cepat bosan dan sulit fokus? 30 misi harian 10–15 menit untuk melatih konsentrasi dan kebiasaan menyelesaikan tugas sampai tuntas, bertahap dari fokus 10 menit naik ke 15 menit. Dilengkapi panduan orang tua, peta perjalanan, dan sertifikat. PDF A4 34 halaman, siap cetak.",
    cover: "buku-30-hari-anak-fokus-belajar.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/36e5896205e0",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas 1 SD — Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (53 Berkas)",
    detail: "Perangkat Guru • Kelas 1 SD • 2026/2027 • 53 berkas",
    description:
      "Paket satuan khusus guru Kelas 1 SD, lengkap satu tahun pelajaran: administrasi CP/TP/ATP/Prota/Promes/KKTP, Modul Ajar/RPM, LKPD, asesmen berkunci dan rubrik, jurnal, remedial-pengayaan, kokurikuler, refleksi guru, checklist supervisi, Excel daftar hadir dan rekap nilai berumus, plus Buku Materi. Total 53 berkas Word, Excel, dan PDF siap edit.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-1-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/86emnkmqymvz",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas 2 SD — Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (53 Berkas)",
    detail: "Perangkat Guru • Kelas 2 SD • 2026/2027 • 53 berkas",
    description:
      "Paket satuan khusus guru Kelas 2 SD, lengkap satu tahun pelajaran: administrasi, Modul Ajar/RPM, LKPD, asesmen berkunci, jurnal, remedial-pengayaan, Excel hadir dan rekap nilai berumus, plus Buku Materi. Total 53 berkas Word, Excel, dan PDF siap edit.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-2-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/48ej20dnxqwl",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas 3 SD — Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (69 Berkas)",
    detail: "Perangkat Guru • Kelas 3 SD • 2026/2027 • 69 berkas",
    description:
      "Paket satuan khusus guru Kelas 3 SD, lengkap satu tahun pelajaran: administrasi, 24 Modul Ajar/RPM dan LKPD termasuk IPAS dan Bahasa Inggris, asesmen 240 soal + kunci, jurnal, remedial-pengayaan, Excel daftar hadir dan rekap nilai berumus, plus Buku Materi 89 halaman. Total 69 berkas Word, Excel, dan PDF siap edit.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/kex5o3845okg",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas 4 SD — Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (103 Berkas)",
    detail: "Perangkat Guru • Kelas 4 SD • 2026/2027 • 103 berkas • termasuk Bahasa Jawa",
    description:
      "Paket satuan khusus guru Kelas 4 SD, lengkap satu tahun pelajaran termasuk Bahasa Jawa: administrasi, Modul Ajar/RPM, LKPD, asesmen berkunci, jurnal, remedial-pengayaan, Excel daftar hadir dan rekap nilai berumus, plus Buku Materi. Total 103 berkas Word, Excel, dan PDF siap edit.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-4-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/eeml5nqw0rm6",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas 5 SD — Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (69 Berkas)",
    detail: "Perangkat Guru • Kelas 5 SD • 2026/2027 • 69 berkas",
    description:
      "Paket satuan khusus guru Kelas 5 SD, lengkap satu tahun pelajaran: administrasi, 24 Modul Ajar/RPM dan LKPD, asesmen 240 soal + kunci, jurnal, remedial-pengayaan, Excel daftar hadir dan rekap nilai berumus, plus Buku Materi 89 halaman. Total 69 berkas Word, Excel, dan PDF siap edit.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-5-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/jqxk498g8eyd",
    premiumBonus: true,
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas 6 SD — Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (69 Berkas)",
    detail: "Perangkat Guru • Kelas 6 SD • 2026/2027 • 69 berkas",
    description:
      "Paket satuan khusus guru Kelas 6 SD, lengkap satu tahun pelajaran: administrasi, 24 Modul Ajar/RPM dan LKPD, asesmen 240 soal + kunci, jurnal, remedial-pengayaan, Excel daftar hadir dan rekap nilai berumus, plus Buku Materi 89 halaman. Total 69 berkas Word, Excel, dan PDF siap edit.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-6-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/rykzdw8exqxy",
    premiumBonus: true,
  },
  {
    title: "Kumpulan Prompt untuk Guru — GradeUp Studio",
    detail: "Untuk Guru • 161 halaman • 7 bab • 31 prompt teruji",
    description:
      "Kumpulan prompt siap salin untuk guru dalam 161 halaman A4 dan 7 bab, berisi 31 prompt teruji lengkap dengan preview hasil jadi untuk membantu pekerjaan administrasi dan pembelajaran.",
    cover: "buku-kumpulan-prompt-untuk-guru.webp",
    price: 10000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/1zkp41g8nd0j",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK Kelas 1 SD Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 1 SD • 2026/2027 • 8 bab",
    description:
      "Paket perangkat ajar PJOK khusus guru Kelas 1 SD tahun pelajaran 2026/2027, 8 bab semester ganjil dan genap berisi modul, LKPD, asesmen, dan buku materi siap pakai.",
    cover: "buku-perangkat-ajar-pjok-kelas-1-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/mloenee0ym7k",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK Kelas 2 SD Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 2 SD • 2026/2027 • 8 bab",
    description:
      "Paket perangkat ajar PJOK khusus guru Kelas 2 SD tahun pelajaran 2026/2027, 8 bab semester ganjil dan genap berisi modul, LKPD, asesmen, dan buku materi siap pakai.",
    cover: "buku-perangkat-ajar-pjok-kelas-2-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/o3nqp6p2l5wm",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK Kelas 3 SD Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 3 SD • 2026/2027 • 8 bab",
    description:
      "Paket perangkat ajar PJOK khusus guru Kelas 3 SD tahun pelajaran 2026/2027, 8 bab semester ganjil dan genap berisi modul, LKPD, asesmen, dan buku materi siap pakai.",
    cover: "buku-perangkat-ajar-pjok-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/k6g7lw1yqlvl",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK Kelas 4 SD Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 4 SD • 2026/2027 • 8 bab",
    description:
      "Paket perangkat ajar PJOK khusus guru Kelas 4 SD tahun pelajaran 2026/2027, 8 bab semester ganjil dan genap berisi modul, LKPD, asesmen, dan buku materi siap pakai.",
    cover: "buku-perangkat-ajar-pjok-kelas-4-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/v4yq2jgpwyv5",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK Kelas 5 SD Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 5 SD • 2026/2027 • 8 bab",
    description:
      "Paket perangkat ajar PJOK khusus guru Kelas 5 SD tahun pelajaran 2026/2027, 8 bab semester ganjil dan genap berisi modul, LKPD, asesmen, dan buku materi siap pakai.",
    cover: "buku-perangkat-ajar-pjok-kelas-5-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/k3qo00vxexn4",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK Kelas 6 SD Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 6 SD • 2026/2027 • 8 bab",
    description:
      "Paket perangkat ajar PJOK khusus guru Kelas 6 SD tahun pelajaran 2026/2027, 8 bab semester ganjil dan genap berisi modul, LKPD, asesmen, dan buku materi siap pakai.",
    cover: "buku-perangkat-ajar-pjok-kelas-6-sd.webp",
    price: 25000,
    normalPrice: 99000,
    url: "https://lynk.id/gradeupstudio/6k1p94eqk8kx",
  },
  {
    title:
      "Paket Perangkat Ajar PJOK SD Kelas 1-6 Pembelajaran Mendalam Tahun Pelajaran 2026/2027",
    detail: "Perangkat Guru • PJOK Kelas 1–6 SD • 2026/2027 • 222 berkas",
    description:
      "Bundle perangkat ajar PJOK untuk guru kelas 1–6 SD tahun pelajaran 2026/2027: 222 berkas Word, Excel, dan PDF siap edit untuk pembelajaran satu tahun pelajaran.",
    cover: "buku-perangkat-ajar-pjok-kelas-1-6-sd.webp",
    price: 69000,
    normalPrice: 199000,
    url: "https://lynk.id/gradeupstudio/plj3p3kew3q5",
  },
  {
    title: "Kalkulator Jari Anak SD: 600 Latihan Tambah Kurang Kali Bagi",
    detail: "Anak SD • 600 latihan berhitung",
    description:
      "600 latihan tambah, kurang, kali, dan bagi dengan metode kalkulator jari untuk membantu anak SD berhitung lebih cepat dan percaya diri.",
    cover: "buku-kalkulator-jari-anak-sd.webp",
    price: 25000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/qlx41xnqexg0",
    premiumBonus: true,
  },
  {
    title:
      "Perkalian Cepat Anak SD — 120 Soal Kelas 2–4 + Trik Jari & Kunci Jawaban (Gratis)",
    detail: "Kelas 2–4 SD • 120 soal • Gratis",
    description:
      "120 soal perkalian cepat untuk kelas 2–4 SD dengan trik jari dan kunci jawaban, gratis untuk melatih anak hafal perkalian dengan cara yang menyenangkan.",
    cover: "buku-perkalian-cepat-anak-sd.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/ddzqnr543gzw",
  },
  {
    title:
      "Bundle Worksheet Matematika SD Kelas 4–6 + Kunci & Cara Singkat (600 Soal)",
    detail: "Kelas 4–6 SD • 600 soal",
    description:
      "Kumpulan worksheet Matematika untuk kelas 4–6 SD lengkap dengan kunci jawaban dan cara singkat, siap dicetak atau dikerjakan langsung.",
    cover: "buku-bundle-worksheet-matematika-sd.webp",
    price: 55000,
    normalPrice: 89000,
    url: "https://lynk.id/gradeupstudio/8l652kp2eo58",
    featured: true,
  },
  {
    title:
      "Latihan Matematika Kelas 5 SD — 240 Soal + Kunci & Cara Singkat (PDF Siap Cetak A4)",
    detail: "Kelas 5 SD • 240 soal",
    description:
      "Latihan Matematika kelas 5 SD dengan kunci jawaban dan cara singkat, PDF siap cetak A4 untuk belajar di rumah.",
    cover: "buku-latihan-matematika-kelas-5-sd.webp",
    price: 22000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/6p3kllzgl2mm",
  },
  {
    title: "Latihan Matematika Kelas 4 SD + Kunci & Cara Singkat (184 Soal Baru)",
    detail: "Kelas 4 SD • 184 soal",
    description:
      "Latihan Matematika kelas 4 SD dengan kunci jawaban dan cara singkat, siap cetak untuk belajar di rumah.",
    cover: "buku-latihan-matematika-kelas-4-sd.webp",
    price: 17000,
    normalPrice: 39000,
    url: "https://lynk.id/gradeupstudio/mw08ee7jemqw",
  },
  {
    title: "Latihan Matematika Kelas 6 SD + Kunci & Cara Singkat (200 Soal Baru)",
    detail: "Kelas 6 SD • 200 soal",
    description:
      "Latihan Matematika kelas 6 SD dengan kunci jawaban dan cara singkat, jembatan menuju SMP yang siap cetak.",
    cover: "buku-latihan-matematika-kelas-6-sd.webp",
    price: 19000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/m18044m8e6ok",
  },
  {
    title:
      "Bundle Worksheet Matematika SD Kelas 1–3 — 360 Soal Visual + Kunci & Cara Singkat",
    detail: "Kelas 1–3 SD • 360 soal visual",
    description:
      "Worksheet Matematika visual untuk kelas 1–3 SD dengan huruf besar sesuai usia, lengkap dengan kunci dan cara singkat.",
    cover: "buku-bundle-worksheet-matematika-sd-1-3.webp",
    price: 35000,
    normalPrice: 69000,
    url: "https://lynk.id/gradeupstudio/9l27zzgkgylg",
  },
  {
    title:
      "Bahasa Inggris SD Kelas 4–6: Workbook 90 Hari — 240 Latihan + Kunci Jawaban",
    detail: "Kelas 4–6 SD • 90 hari • 240 latihan",
    description:
      "Workbook Bahasa Inggris 90 hari untuk kelas 4–6 SD, berisi latihan harian, proyek mini, dan kunci jawaban lengkap.",
    cover: "buku-bahasa-inggris-sd-4-6.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/p31kzzerzjp2",
  },
  {
    title: "Bahasa Indonesia & Literasi SD Kelas 4–6 — 180 Soal Berbasis Teks",
    detail: "Kelas 4–6 SD • 180 soal berbasis teks",
    description:
      "Latihan Bahasa Indonesia dan literasi untuk kelas 4–6 SD dengan teks berilustrasi dan soal berbasis teks.",
    cover: "buku-bahasa-indonesia-literasi-sd-4-6.webp",
    price: 35000,
    normalPrice: 69000,
    url: "https://lynk.id/gradeupstudio/4z54enl5z7vz",
  },
  {
    title:
      "Bundle Worksheet IPAS SD Kelas 4–6 — 270 Soal + Ringkasan Konsep + Kunci & Pembahasan Ringkas",
    detail: "Kelas 4–6 SD • 270 soal",
    description:
      "Worksheet IPAS kelas 4–6 SD lengkap dengan ringkasan konsep, kunci jawaban, dan pembahasan ringkas.",
    cover: "buku-bundle-worksheet-ipas-sd-4-6.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/l713kr6dn879",
  },
  {
    title:
      "Planner Belajar 30 Hari SD 4–6 & SMP — 30 Planner + Peta Misi 4 Level + Tracker (Printable A4)",
    detail: "Kelas 4–6 SD & SMP • 30 hari",
    description:
      "Planner belajar 30 hari yang bisa dicetak, lengkap dengan peta misi 4 level dan tracker untuk membangun kebiasaan belajar.",
    cover: "buku-planner-belajar-30-hari.webp",
    price: 10000,
    normalPrice: 15000,
    url: "https://lynk.id/gradeupstudio/4rlky75r0lee",
  },
  {
    title:
      "LKPD Matematika Kelas 1 SD Semester 1 dan 2 (68 Halaman • 324 Butir Soal)",
    detail: "Kelas 1 SD • Semester 1 dan 2 • 68 halaman • 324 butir soal",
    description:
      "Lembar Kerja Peserta Didik Matematika kelas 1 SD untuk semester 1 dan 2, berisi 324 butir soal dalam 68 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-matematika-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/81e9xx6ygj0e",
    premiumBonus: true,
  },
  {
    title:
      "LKPD Matematika Kelas 2 SD Semester 1 dan 2 (68 Halaman • 299 Butir Soal)",
    detail: "Kelas 2 SD • Semester 1 dan 2 • 68 halaman • 299 butir soal",
    description:
      "Lembar Kerja Peserta Didik Matematika kelas 2 SD untuk semester 1 dan 2, berisi 299 butir soal dalam 68 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-matematika-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/p4x300jzj71d",
  },
  {
    title:
      "LKPD Matematika Kelas 3 SD Semester 1 dan 2 (74 Halaman • 470 Butir Soal)",
    detail: "Kelas 3 SD • Semester 1 dan 2 • 74 halaman • 470 butir soal",
    description:
      "Lembar Kerja Peserta Didik Matematika kelas 3 SD untuk semester 1 dan 2, berisi 470 butir soal dalam 74 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-matematika-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/97kp11kemnd9",
  },
  {
    title:
      "LKPD Matematika Kelas 4 SD Semester 1 dan 2 (80 Halaman • 359 Butir Soal)",
    detail: "Kelas 4 SD • Semester 1 dan 2 • 80 halaman • 359 butir soal",
    description:
      "Lembar Kerja Peserta Didik Matematika kelas 4 SD untuk semester 1 dan 2, berisi 359 butir soal dalam 80 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-matematika-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/ygxrlrz0qrkn",
  },
  {
    title:
      "LKPD Matematika Kelas 5 SD Semester 1 dan 2 (94 Halaman • 414 Butir Soal)",
    detail: "Kelas 5 SD • Semester 1 dan 2 • 94 halaman • 414 butir soal",
    description:
      "Lembar Kerja Peserta Didik Matematika kelas 5 SD untuk semester 1 dan 2, berisi 414 butir soal dalam 94 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-matematika-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/g4l3x30dqzgl",
  },
  {
    title:
      "LKPD Matematika Kelas 6 SD Semester 1 dan 2 (87 Halaman • 372 Butir Soal)",
    detail: "Kelas 6 SD • Semester 1 dan 2 • 87 halaman • 372 butir soal",
    description:
      "Lembar Kerja Peserta Didik Matematika kelas 6 SD untuk semester 1 dan 2, berisi 372 butir soal dalam 87 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-matematika-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/wlxn3nkvnqmz",
  },
  {
    title:
      "LKPD Bahasa Indonesia Kelas 1 SD Semester 1 dan 2 (65 Halaman • 204 Butir Soal)",
    detail: "Kelas 1 SD • Semester 1 dan 2 • 65 halaman • 204 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Indonesia kelas 1 SD untuk semester 1 dan 2, berisi 204 butir soal dalam 65 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-indonesia-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/gvrgl5ydyppe",
  },
  {
    title:
      "LKPD Bahasa Indonesia Kelas 2 SD Semester 1 dan 2 (69 Halaman • 270 Butir Soal)",
    detail: "Kelas 2 SD • Semester 1 dan 2 • 69 halaman • 270 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Indonesia kelas 2 SD untuk semester 1 dan 2, berisi 270 butir soal dalam 69 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-indonesia-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/ydx632le4od6",
  },
  {
    title:
      "LKPD Bahasa Indonesia Kelas 3 SD Semester 1 dan 2 (75 Halaman • 192 Butir Soal)",
    detail: "Kelas 3 SD • Semester 1 dan 2 • 75 halaman • 192 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Indonesia kelas 3 SD untuk semester 1 dan 2, berisi 192 butir soal dalam 75 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-indonesia-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/xvx23r2o1w41",
  },
  {
    title:
      "LKPD Bahasa Indonesia Kelas 4 SD Semester 1 dan 2 (81 Halaman • 252 Butir Soal)",
    detail: "Kelas 4 SD • Semester 1 dan 2 • 81 halaman • 252 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Indonesia kelas 4 SD untuk semester 1 dan 2, berisi 252 butir soal dalam 81 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-indonesia-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/nkerdn0xok93",
  },
  {
    title:
      "LKPD Bahasa Indonesia Kelas 5 SD Semester 1 dan 2 (86 Halaman • 226 Butir Soal)",
    detail: "Kelas 5 SD • Semester 1 dan 2 • 86 halaman • 226 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Indonesia kelas 5 SD untuk semester 1 dan 2, berisi 226 butir soal dalam 86 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-indonesia-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/64eyvxq0jd3n",
  },
  {
    title:
      "LKPD Bahasa Indonesia Kelas 6 SD Semester 1 dan 2 (87 Halaman • 234 Butir Soal)",
    detail: "Kelas 6 SD • Semester 1 dan 2 • 87 halaman • 234 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Indonesia kelas 6 SD untuk semester 1 dan 2, berisi 234 butir soal dalam 87 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-indonesia-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/wex1yj8dxq9v",
  },
  {
    title:
      "LKPD IPAS Kelas 3 SD Semester 1 dan 2 (72 Halaman • 238 Butir Soal)",
    detail: "Kelas 3 SD • Semester 1 dan 2 • 72 halaman • 238 butir soal",
    description:
      "Lembar Kerja Peserta Didik IPAS kelas 3 SD untuk semester 1 dan 2, berisi 238 butir soal dalam 72 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-ipas-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/k7xw3v9k2mkl",
  },
  {
    title:
      "LKPD IPAS Kelas 4 SD Semester 1 dan 2 (77 Halaman • 266 Butir Soal)",
    detail: "Kelas 4 SD • Semester 1 dan 2 • 77 halaman • 266 butir soal",
    description:
      "Lembar Kerja Peserta Didik IPAS kelas 4 SD untuk semester 1 dan 2, berisi 266 butir soal dalam 77 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-ipas-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/jwxd21gjjmq1",
  },
  {
    title:
      "LKPD IPAS Kelas 5 SD Semester 1 dan 2 (80 Halaman • 268 Butir Soal)",
    detail: "Kelas 5 SD • Semester 1 dan 2 • 80 halaman • 268 butir soal",
    description:
      "Lembar Kerja Peserta Didik IPAS kelas 5 SD untuk semester 1 dan 2, berisi 268 butir soal dalam 80 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-ipas-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/kvx6yllrv737",
  },
  {
    title:
      "LKPD IPAS Kelas 6 SD Semester 1 dan 2 (82 Halaman • 239 Butir Soal)",
    detail: "Kelas 6 SD • Semester 1 dan 2 • 82 halaman • 239 butir soal",
    description:
      "Lembar Kerja Peserta Didik IPAS kelas 6 SD untuk semester 1 dan 2, berisi 239 butir soal dalam 82 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-ipas-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/gx0w79z3qre5",
  },
  {
    title:
      "LKPD PAI Kelas 1 SD Semester 1 dan 2 (66 Halaman • 236 Butir Soal)",
    detail: "Kelas 1 SD • Semester 1 dan 2 • 66 halaman • 236 butir soal",
    description:
      "Lembar Kerja Peserta Didik Pendidikan Agama Islam kelas 1 SD untuk semester 1 dan 2, berisi 236 butir soal dalam 66 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pai-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/wlxgg8x3k58q",
  },
  {
    title:
      "LKPD PAI Kelas 2 SD Semester 1 dan 2 (67 Halaman • 320 Butir Soal)",
    detail: "Kelas 2 SD • Semester 1 dan 2 • 67 halaman • 320 butir soal",
    description:
      "Lembar Kerja Peserta Didik Pendidikan Agama Islam kelas 2 SD untuk semester 1 dan 2, berisi 320 butir soal dalam 67 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pai-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/ey2xxnxrz42k",
  },
  {
    title:
      "LKPD PAI Kelas 3 SD Semester 1 dan 2 (78 Halaman • 285 Butir Soal)",
    detail: "Kelas 3 SD • Semester 1 dan 2 • 78 halaman • 285 butir soal",
    description:
      "Lembar Kerja Peserta Didik Pendidikan Agama Islam kelas 3 SD untuk semester 1 dan 2, berisi 285 butir soal dalam 78 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pai-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/6reoo6wzx0r0",
  },
  {
    title:
      "LKPD PAI Kelas 4 SD Semester 1 dan 2 (76 Halaman • 230 Butir Soal)",
    detail: "Kelas 4 SD • Semester 1 dan 2 • 76 halaman • 230 butir soal",
    description:
      "Lembar Kerja Peserta Didik Pendidikan Agama Islam kelas 4 SD untuk semester 1 dan 2, berisi 230 butir soal dalam 76 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pai-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/7leggzkjp7vq",
  },
  {
    title:
      "LKPD PAI Kelas 5 SD Semester 1 dan 2 (84 Halaman • 278 Butir Soal)",
    detail: "Kelas 5 SD • Semester 1 dan 2 • 84 halaman • 278 butir soal",
    description:
      "Lembar Kerja Peserta Didik Pendidikan Agama Islam kelas 5 SD untuk semester 1 dan 2, berisi 278 butir soal dalam 84 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pai-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/60e223dogv2w",
  },
  {
    title:
      "LKPD PAI Kelas 6 SD Semester 1 dan 2 (82 Halaman • 216 Butir Soal)",
    detail: "Kelas 6 SD • Semester 1 dan 2 • 82 halaman • 216 butir soal",
    description:
      "Lembar Kerja Peserta Didik Pendidikan Agama Islam kelas 6 SD untuk semester 1 dan 2, berisi 216 butir soal dalam 82 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-pai-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/8kepp5p6p7wv",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 1 SD — Semester 1 dan 2",
    detail: "Kelas 1 SD • LKPD Pendidikan Pancasila • Semester 1 dan 2",
    description: "LKPD Pendidikan Pancasila kelas 1 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/24e3xjxl7e0z",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 2 SD — Semester 1 dan 2",
    detail: "Kelas 2 SD • LKPD Pendidikan Pancasila • Semester 1 dan 2",
    description: "LKPD Pendidikan Pancasila kelas 2 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/wex7w18lq11z",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 3 SD — Semester 1 dan 2",
    detail: "Kelas 3 SD • LKPD Pendidikan Pancasila • Semester 1 dan 2",
    description: "LKPD Pendidikan Pancasila kelas 3 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/gov61r7gdmng",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 4 SD — Semester 1 dan 2",
    detail: "Kelas 4 SD • LKPD Pendidikan Pancasila • Semester 1 dan 2",
    description: "LKPD Pendidikan Pancasila kelas 4 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/enmrwkdkond1",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 5 SD — Semester 1 dan 2",
    detail: "Kelas 5 SD • LKPD Pendidikan Pancasila • Semester 1 dan 2",
    description: "LKPD Pendidikan Pancasila kelas 5 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/6meqdodxkpkp",
  },
  {
    title: "LKPD Pendidikan Pancasila Kelas 6 SD — Semester 1 dan 2",
    detail: "Kelas 6 SD • LKPD Pendidikan Pancasila • Semester 1 dan 2",
    description: "LKPD Pendidikan Pancasila kelas 6 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pendidikan-pancasila-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/8xevn79nn719",
  },
  {
    title:
      "LKPD Bahasa Inggris Kelas 3 SD Semester 1 dan 2 (76 Halaman • 318 Butir Soal)",
    detail: "Kelas 3 SD • Semester 1 dan 2 • 76 halaman • 318 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Inggris kelas 3 SD untuk semester 1 dan 2, berisi 318 butir soal dalam 76 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-inggris-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/jjx33z8klxdk",
  },
  {
    title:
      "LKPD Bahasa Inggris Kelas 4 SD Semester 1 dan 2 (77 Halaman • 336 Butir Soal)",
    detail: "Kelas 4 SD • Semester 1 dan 2 • 77 halaman • 336 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Inggris kelas 4 SD untuk semester 1 dan 2, berisi 336 butir soal dalam 77 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-inggris-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/nne22l3n1ex8",
  },
  {
    title:
      "LKPD Bahasa Inggris Kelas 5 SD Semester 1 dan 2 (86 Halaman • 242 Butir Soal)",
    detail: "Kelas 5 SD • Semester 1 dan 2 • 86 halaman • 242 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Inggris kelas 5 SD untuk semester 1 dan 2, berisi 242 butir soal dalam 86 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-inggris-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/ggl990d110yz",
  },
  {
    title:
      "LKPD Bahasa Inggris Kelas 6 SD Semester 1 dan 2 (84 Halaman • 292 Butir Soal)",
    detail: "Kelas 6 SD • Semester 1 dan 2 • 84 halaman • 292 butir soal",
    description:
      "Lembar Kerja Peserta Didik Bahasa Inggris kelas 6 SD untuk semester 1 dan 2, berisi 292 butir soal dalam 84 halaman yang siap dicetak dan dikerjakan.",
    cover: "buku-lkpd-bahasa-inggris-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/vyxqqg60rp4x",
  },
  {
    title: "LKPD Koding & Kecerdasan Artifisial (KKA) Kelas 5 SD — Semester 1 dan 2",
    detail: "Kelas 5 SD • LKPD Koding & Kecerdasan Artifisial (KKA) • Semester 1 dan 2",
    description: "LKPD Koding & Kecerdasan Artifisial (KKA) kelas 5 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-kka-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/6medyl0g356z",
    premiumBonus: true,
  },
  {
    title: "LKPD Koding & Kecerdasan Artifisial (KKA) Kelas 6 SD — Semester 1 dan 2",
    detail: "Kelas 6 SD • LKPD Koding & Kecerdasan Artifisial (KKA) • Semester 1 dan 2",
    description: "LKPD Koding & Kecerdasan Artifisial (KKA) kelas 6 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-kka-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/e8zq3gz3x2q8",
  },
  {
    title: "LKPD Seni Rupa Kelas 1 SD — Semester 1 dan 2",
    detail: "Kelas 1 SD • LKPD Seni Rupa • Semester 1 dan 2",
    description: "LKPD Seni Rupa kelas 1 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-seni-rupa-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/g4r9lqzmgm78",
  },
  {
    title: "LKPD Seni Rupa Kelas 2 SD — Semester 1 dan 2",
    detail: "Kelas 2 SD • LKPD Seni Rupa • Semester 1 dan 2",
    description: "LKPD Seni Rupa kelas 2 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-seni-rupa-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/gx1pzdz7eelk",
  },
  {
    title: "LKPD Seni Rupa Kelas 3 SD — Semester 1 dan 2",
    detail: "Kelas 3 SD • LKPD Seni Rupa • Semester 1 dan 2",
    description: "LKPD Seni Rupa kelas 3 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-seni-rupa-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/0le612go1dke",
  },
  {
    title: "LKPD Seni Rupa Kelas 4 SD — Semester 1 dan 2",
    detail: "Kelas 4 SD • LKPD Seni Rupa • Semester 1 dan 2",
    description: "LKPD Seni Rupa kelas 4 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-seni-rupa-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/23ewz7y52ddo",
  },
  {
    title: "LKPD Seni Rupa Kelas 5 SD — Semester 1 dan 2",
    detail: "Kelas 5 SD • LKPD Seni Rupa • Semester 1 dan 2",
    description: "LKPD Seni Rupa kelas 5 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-seni-rupa-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/xexrwpojjnp0",
  },
  {
    title: "LKPD Seni Rupa Kelas 6 SD — Semester 1 dan 2",
    detail: "Kelas 6 SD • LKPD Seni Rupa • Semester 1 dan 2",
    description: "LKPD Seni Rupa kelas 6 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-seni-rupa-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/6ke86py723nw",
  },
  {
    title: "LKPD PJOK Kelas 1 SD — Semester 1 dan 2",
    detail: "Kelas 1 SD • LKPD PJOK • Semester 1 dan 2",
    description: "LKPD PJOK kelas 1 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pjok-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/lkx7wpmq7147",
  },
  {
    title: "LKPD PJOK Kelas 2 SD — Semester 1 dan 2",
    detail: "Kelas 2 SD • LKPD PJOK • Semester 1 dan 2",
    description: "LKPD PJOK kelas 2 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pjok-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/62e9j6md5p6x",
  },
  {
    title: "LKPD PJOK Kelas 3 SD — Semester 1 dan 2",
    detail: "Kelas 3 SD • LKPD PJOK • Semester 1 dan 2",
    description: "LKPD PJOK kelas 3 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pjok-kelas-3-sd.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/02evjdppdojo",
  },
  {
    title: "LKPD PJOK Kelas 4 SD — Semester 1 dan 2",
    detail: "Kelas 4 SD • LKPD PJOK • Semester 1 dan 2",
    description: "LKPD PJOK kelas 4 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pjok-kelas-4-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/r4knlql0dx94",
  },
  {
    title: "LKPD PJOK Kelas 5 SD — Semester 1 dan 2",
    detail: "Kelas 5 SD • LKPD PJOK • Semester 1 dan 2",
    description: "LKPD PJOK kelas 5 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pjok-kelas-5-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/lvx5ndmvzpww",
  },
  {
    title: "LKPD PJOK Kelas 6 SD — Semester 1 dan 2",
    detail: "Kelas 6 SD • LKPD PJOK • Semester 1 dan 2",
    description: "LKPD PJOK kelas 6 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-pjok-kelas-6-sd.webp",
    price: 29000,
    normalPrice: 59000,
    url: "https://lynk.id/gradeupstudio/yvx2onxzo8zg",
  },
  {
    title: "LKPD Fondasi Lingkungan & Alam Kelas 1 SD — Semester 1 dan 2",
    detail: "Kelas 1 SD • LKPD Fondasi Lingkungan & Alam • Semester 1 dan 2",
    description: "LKPD Fondasi Lingkungan & Alam kelas 1 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-fondasi-lingkungan-alam-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/61edxv3kj6d3",
  },
  {
    title: "LKPD Fondasi Lingkungan & Alam Kelas 2 SD — Semester 1 dan 2",
    detail: "Kelas 2 SD • LKPD Fondasi Lingkungan & Alam • Semester 1 dan 2",
    description: "LKPD Fondasi Lingkungan & Alam kelas 2 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-fondasi-lingkungan-alam-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/nrepvqmnjvdw",
  },
  {
    title: "LKPD Fondasi Bahasa Inggris Lisan Kelas 1 SD — Semester 1 dan 2",
    detail: "Kelas 1 SD • LKPD Fondasi Bahasa Inggris Lisan • Semester 1 dan 2",
    description: "LKPD Fondasi Bahasa Inggris Lisan kelas 1 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-fondasi-bahasa-inggris-lisan-kelas-1-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/36epjeq11l0e",
  },
  {
    title: "LKPD Fondasi Bahasa Inggris Lisan Kelas 2 SD — Semester 1 dan 2",
    detail: "Kelas 2 SD • LKPD Fondasi Bahasa Inggris Lisan • Semester 1 dan 2",
    description: "LKPD Fondasi Bahasa Inggris Lisan kelas 2 SD semester 1 dan 2 yang siap dicetak dan dikerjakan untuk latihan di rumah maupun di kelas.",
    cover: "buku-lkpd-fondasi-bahasa-inggris-lisan-kelas-2-sd.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/kexd7x3gr2rp",
  },
  {
    title:
      "Bundle Worksheet Matematika SMP Kelas 7–9 + Kunci & Cara Singkat (480 Soal)",
    detail: "Kelas 7–9 SMP • 480 soal",
    description:
      "Kumpulan worksheet Matematika kelas 7–9 SMP lengkap dengan kunci jawaban dan cara singkat, siap cetak A4.",
    cover: "buku-bundle-worksheet-matematika-smp-7-9.webp",
    price: 55000,
    normalPrice: 89000,
    url: "https://lynk.id/gradeupstudio/4r3koo4x5mlx",
    premiumBonus: true,
  },
  {
    title:
      "Bundle Worksheet Bahasa Inggris SMP Kelas 7–9 — 360 Grammar, Reading & Writing + Kunci & Pembahasan",
    detail: "Kelas 7–9 SMP • 360 latihan",
    description:
      "Worksheet Bahasa Inggris kelas 7–9 SMP berisi latihan grammar, reading, dan writing lengkap dengan kunci jawaban dan pembahasan.",
    cover: "buku-bundle-worksheet-bahasa-inggris-smp-7-9.webp",
    price: 39000,
    normalPrice: 79000,
    url: "https://lynk.id/gradeupstudio/lml83e01qgln",
  },
  {
    title:
      "Bundle Worksheet IPA SMP Kelas 7–9 — 360 Soal + Ringkasan Konsep Visual + Eksperimen di Rumah",
    detail: "Kelas 7–9 SMP • 360 soal",
    description:
      "Worksheet IPA kelas 7–9 SMP dengan ringkasan konsep visual dan eksperimen sederhana yang bisa dilakukan di rumah.",
    cover: "buku-bundle-worksheet-ipa-smp-7-9.webp",
    price: 43000,
    url: "https://lynk.id/gradeupstudio/01gkrq5myz54",
  },
  {
    title:
      "Bundle Worksheet IPS SMP Kelas 7–9 — 360 Soal Geografi, Sejarah, Ekonomi + Kunci & Pembahasan",
    detail: "Kelas 7–9 SMP • 360 soal",
    description:
      "Worksheet IPS kelas 7–9 SMP mencakup Geografi, Sejarah, dan Ekonomi, lengkap dengan kunci jawaban dan pembahasan.",
    cover: "buku-bundle-worksheet-ips-smp-7-9.webp",
    price: 39000,
    url: "https://lynk.id/gradeupstudio/kw9xz7je7018",
  },
  {
    title:
      "Bundle Worksheet Bahasa Indonesia SMP Kelas 7–9 — 360 Latihan + Kunci & Pembahasan",
    detail: "Kelas 7–9 SMP • 360 latihan",
    description:
      "Worksheet Bahasa Indonesia kelas 7–9 SMP berisi latihan membaca, menulis, dan literasi kritis lengkap dengan kunci jawaban dan pembahasan.",
    cover: "buku-bundle-worksheet-bahasa-indonesia-smp-7-9.webp",
    price: 39000,
    normalPrice: 79000,
    url: "https://lynk.id/gradeupstudio/4w6edvv6r993",
  },
  {
    title:
      "Siap UTBK SNBT 2027: 7 Subtes, 648 Soal + 4 Simulasi dan Pembahasan",
    detail: "SMA & gap year • 7 subtes • 648 soal • 4 simulasi",
    description:
      "Program persiapan UTBK SNBT 2027 berisi latihan 7 subtes, 648 soal dengan pembahasan, dan 4 simulasi untuk mengukur kesiapan.",
    cover: "buku-siap-utbk-snbt-2027.webp",
    price: 89000,
    normalPrice: 159000,
    url: "https://lynk.id/gradeupstudio/j897go2emgv8",
  },
  {
    title: "Matematika SMA Kelas 10-12: 810 Soal + Pembahasan",
    detail: "Kelas 10–12 SMA • 810 soal • 18 bab",
    description:
      "Latihan Matematika SMA kelas 10–12 berisi 810 soal dari 18 bab lengkap dengan pembahasan, termasuk paket ujian/TKA dan fondasi UTBK.",
    cover: "buku-matematika-sma-kelas-10-12.webp",
    price: 59000,
    normalPrice: 149000,
    url: "https://lynk.id/gradeupstudio/gxwl63rlrxdo",
    premiumBonus: true,
  },
  {
    title:
      "7 Hari Lancar Berhitung — Mini Workbook Matematika SD Kelas 4–6 (70 Soal, Gratis)",
    detail: "Kelas 4–6 SD • 70 soal • 7 hari",
    description:
      "Mini workbook latihan berhitung selama 7 hari untuk kelas 4–6 SD, lengkap dengan kunci jawaban dan cara singkat.",
    cover: "buku-7-hari-lancar-berhitung.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/63n287lz57xl",
    featured: true,
  },
  {
    title: "[GRATIS] Contoh LKPD SD Semua Mapel — 16 Halaman, 73 Butir Soal",
    detail: "SD • Contoh LKPD semua mapel • 16 halaman • Gratis",
    description: "Contoh gratis LKPD SD semua mata pelajaran sebanyak 16 halaman berisi 73 butir soal, untuk melihat isi dan kualitas LKPD GradeUp sebelum membeli paket lengkapnya.",
    cover: "buku-contoh-lkpd-sd-semua-mapel-gratis.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/zgxygxk9g2pr",
  },
  {
    title: "[GRATIS] Contoh Perangkat Ajar Guru — 16 Halaman (Bukan Paket Lengkap)",
    detail: "Guru • Contoh perangkat ajar • 16 halaman • Gratis",
    description: "Contoh gratis perangkat ajar guru sebanyak 16 halaman untuk melihat isi paket perangkat ajar GradeUp; ini contoh, bukan paket lengkapnya.",
    cover: "buku-contoh-perangkat-ajar-guru-gratis.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/gg7jg7ex9xkp",
  },
  {
    title: "[GRATIS] TKA Mini Kelas 6 SD — 16 Halaman, 30 Soal Literasi & Numerasi",
    detail: "Kelas 6 SD • TKA mini • 30 soal • Gratis",
    description: "Latihan TKA mini gratis untuk kelas 6 SD sebanyak 16 halaman berisi 30 soal literasi dan numerasi, pemanasan sebelum program persiapan TKA lengkap.",
    cover: "buku-tka-mini-kelas-6-sd-gratis.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/9okjod8ky6po",
  },
  {
    title: "Ramadan Ceria 30 Hari — Jurnal dan Aktivitas Anak 5–9 Tahun",
    detail: "Usia 5–9 tahun • 30 hari • 98 halaman",
    description:
      "Jurnal dan aktivitas Ramadan selama 30 hari untuk anak usia 5–9 tahun, dilengkapi pelacak ibadah, kisah, dan doa harian.",
    cover: "buku-ramadan-ceria-30-hari.webp",
    price: 35000,
    normalPrice: 69000,
    url: "https://lynk.id/gradeupstudio/4peq9wmqp33l",
    premiumBonus: true,
  },
  {
    title:
      "Paket 25 Kisah Nabi & Rasul Bergambar untuk Anak — 625 Halaman + Aktivitas",
    detail: "Usia 4–8 tahun • 25 buku • 625 halaman",
    description:
      "Paket 25 kisah Nabi dan Rasul bergambar untuk anak, dari Nabi Adam a.s. sampai Nabi Muhammad saw., dilengkapi aktivitas seru di tiap kisah.",
    cover: "buku-paket-25-kisah-nabi-rasul.webp",
    price: 89000,
    normalPrice: 149000,
    url: "https://lynk.id/gradeupstudio/rkdwydew28yr",
  },
  {
    title:
      "Paket Belajar Anak TK Siap SD — 12 Buku Bergambar, 400 Halaman + Panduan Orang Tua",
    detail: "Usia 4–6 tahun • 12 buku • 400 halaman",
    description:
      "Paket belajar anak TK menuju SD berisi 12 buku bergambar dan panduan orang tua untuk mendampingi anak belajar di rumah.",
    cover: "buku-paket-belajar-anak-tk-siap-sd.webp",
    price: 59000,
    url: "https://lynk.id/gradeupstudio/k4rnq7k4e8qe",
  },
  {
    title: "Mewarnai Seru Hewan dan Alam — 42 Gambar + Contoh Warna Anak TK",
    detail: "Anak TK usia 4–6 tahun • 42 gambar mewarnai",
    description:
      "Buku mewarnai hewan dan alam untuk anak TK dengan 42 gambar besar dan contoh warna yang mudah diikuti.",
    cover: "buku-mewarnai-seru-hewan-alam.webp",
    price: 19000,
    url: "https://lynk.id/gradeupstudio/7dpy634gj8k0",
    premiumBonus: true,
  },
  {
    title: "Gunting Tempel dan Motorik Ceria — Aktivitas Anak TK 56 Halaman",
    detail: "Anak TK • 56 halaman aktivitas motorik",
    description:
      "Aktivitas menggunting, menempel, dan melatih motorik halus anak TK dalam 56 halaman yang ceria dan aman didampingi orang tua.",
    cover: "buku-gunting-tempel-motorik-ceria.webp",
    price: 17000,
    normalPrice: 29000,
    url: "https://lynk.id/gradeupstudio/2zd08y76p8d5",
  },
  {
    title: "Labirin dan Mencari Jalan Seru — 32 Labirin Anak TK + Kunci",
    detail: "Anak TK • 32 labirin + kunci jawaban",
    description:
      "32 labirin mencari jalan untuk anak TK yang melatih fokus dan logika, lengkap dengan kunci jawaban.",
    cover: "buku-labirin-mencari-jalan-seru.webp",
    price: 17000,
    normalPrice: 35000,
    url: "https://lynk.id/gradeupstudio/lz2eoqw91o49",
  },
  {
    title: "Cerita Sebelum Tidur Anak Hebat — 9 Cerita Bergambar TK",
    detail: "Usia 4–6 tahun • 9 cerita bergambar",
    description:
      "Sembilan cerita bergambar sebelum tidur untuk anak TK, menemani waktu bercerita bersama orang tua.",
    cover: "buku-cerita-sebelum-tidur-anak-hebat.webp",
    price: 25000,
    normalPrice: 49000,
    url: "https://lynk.id/gradeupstudio/w0x3ly57243w",
  },
  {
    title: "Hijaiyah dan Doa Anak Saleh — 28 Huruf + 10 Doa Harian TK",
    detail: "Anak TK • 28 huruf hijaiyah • 10 doa harian",
    description:
      "Mengenal 28 huruf hijaiyah dan 10 doa harian untuk anak TK dengan ilustrasi lembut dan mudah diikuti.",
    cover: "buku-hijaiyah-doa-anak-saleh.webp",
    price: 22000,
    normalPrice: 45000,
    url: "https://lynk.id/gradeupstudio/rez7jvz5rooe",
  },
  {
    title:
      "Menebalkan Huruf Anak TK — Huruf A–Z Titik-Titik Usia 4–6 Tahun Siap SD (Gratis)",
    detail: "Usia 4–6 tahun • Huruf A–Z • 16 halaman • Gratis",
    description:
      "Latihan menebalkan huruf A–Z titik-titik untuk anak TK usia 4–6 tahun, gratis untuk menyiapkan anak masuk SD dengan motorik halus yang terlatih.",
    cover: "buku-menebalkan-huruf-anak-tk.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/4qe78ogwn654",
  },
  {
    title: "CPNS SKD Level 1 Fondasi: 220 Soal TWK TIU TKP + Pembahasan",
    detail: "CPNS SKD • Level 1 Fondasi • 220 soal",
    description:
      "Latihan fondasi SKD CPNS berisi 220 soal TWK, TIU, dan TKP lengkap dengan pembahasan untuk membangun dasar sebelum drill.",
    cover: "buku-cpns-skd-level-1-fondasi.webp",
    price: 25000,
    url: "https://lynk.id/gradeupstudio/p0xzg4l0r79o",
  },
  {
    title: "CPNS SKD Level 2 Drill: 440 Soal TWK TIU TKP + Pembahasan",
    detail: "CPNS SKD • Level 2 Drill • 440 soal",
    description:
      "Drill SKD CPNS berisi 440 soal TWK, TIU, dan TKP per indikator lengkap dengan pembahasan dan pelacak skor per topik.",
    cover: "buku-cpns-skd-level-2-drill.webp",
    price: 43000,
    url: "https://lynk.id/gradeupstudio/1kew7j57er5y",
  },
  {
    title: "CPNS SKD Level 3 Simulasi: 3 Paket 110 Soal + Strategi",
    detail: "CPNS SKD • Level 3 Simulasi • 3 paket 110 soal",
    description:
      "Tiga simulasi penuh SKD CPNS format CAT, masing-masing 110 soal, lengkap dengan strategi dan pembahasan.",
    cover: "buku-cpns-skd-level-3-simulasi.webp",
    price: 59000,
    url: "https://lynk.id/gradeupstudio/w7xerjxplxvk",
  },
  {
    title: "Bundle CPNS SKD Level 1-3: 990 Soal + Pembahasan",
    detail: "CPNS SKD • Level 1–3 • 990 soal",
    description:
      "Bundle lengkap persiapan SKD CPNS dari fondasi, drill, sampai simulasi: 990 soal TWK, TIU, dan TKP lengkap dengan pembahasan.",
    cover: "buku-bundle-cpns-skd-level-1-3.webp",
    price: 89000,
    normalPrice: 199000,
    url: "https://lynk.id/gradeupstudio/3mekn0ok468x",
    premiumBonus: true,
  },
  {
    title:
      "Simulasi Mini CPNS SKD 30 Soal — TWK, TIU, TKP + Kunci & Pembahasan (Gratis)",
    detail: "CPNS SKD • 30 soal • TWK, TIU, TKP • Gratis",
    description:
      "Simulasi mini SKD CPNS berisi 30 soal TWK, TIU, dan TKP lengkap dengan kunci jawaban dan pembahasan, gratis untuk mengukur kesiapan awal sebelum drill penuh.",
    cover: "buku-simulasi-mini-cpns-skd.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/yoxepm12do81",
  },
  {
    title: "BUMN RBB Level 1 Fondasi: 220 Soal TKD AKHLAK + Pembahasan",
    detail: "Rekrutmen Bersama BUMN • Level 1 Fondasi • 220 soal",
    description:
      "Latihan fondasi Rekrutmen Bersama BUMN berisi 220 soal TKD, AKHLAK, wawasan kebangsaan, dan English lengkap dengan pembahasan dan pelacak skor.",
    cover: "buku-bumn-rbb-level-1-fondasi.webp",
    price: 25000,
    url: "https://lynk.id/gradeupstudio/8neogvvn3zyl",
  },
  {
    title: "BUMN RBB Level 2 Drill: 440 Soal TKD AKHLAK English + Pembahasan",
    detail: "Rekrutmen Bersama BUMN • Level 2 Drill • 440 soal",
    description:
      "Drill Rekrutmen Bersama BUMN berisi 440 soal TKD, AKHLAK, English, wawasan kebangsaan, dan learning agility lengkap dengan pembahasan dan tracker skor.",
    cover: "buku-bumn-rbb-level-2-drill.webp",
    price: 43000,
    url: "https://lynk.id/gradeupstudio/2reqwen85oq1",
  },
  {
    title: "BUMN RBB Level 3 Simulasi: 450 Soal TKD AKHLAK + Pembahasan",
    detail: "Rekrutmen Bersama BUMN • Level 3 Simulasi • 450 soal",
    description:
      "Simulasi Rekrutmen Bersama BUMN berisi 450 soal TKD, AKHLAK, wawasan kebangsaan, English, dan learning agility lengkap dengan pembahasan dan lembar skor.",
    cover: "buku-bumn-rbb-level-3-simulasi.webp",
    price: 59000,
    url: "https://lynk.id/gradeupstudio/85e4v0e5w88x",
  },
  {
    title: "Bundle BUMN RBB Level 1-3: 1.110 Soal + Pembahasan",
    detail: "Rekrutmen Bersama BUMN • Level 1–3 • 1.110 soal",
    description:
      "Bundle lengkap persiapan Rekrutmen Bersama BUMN dari fondasi, drill, sampai simulasi: 1.110 soal TKD, AKHLAK, wawasan kebangsaan, English, dan learning agility lengkap dengan pembahasan.",
    cover: "buku-bundle-bumn-rbb-level-1-3.webp",
    price: 89000,
    url: "https://lynk.id/gradeupstudio/11eo45ze8w72",
  },
  {
    title: "Contoh Soal BUMN: 36 Soal Tahap 1+2 TKD, AKHLAK, English & Learning Agility + Pembahasan — GRATIS",
    detail: "BUMN • 36 soal contoh • Pembahasan • Gratis",
    description: "Contoh soal BUMN gratis sebanyak 36 soal tahap 1 dan 2 (TKD, AKHLAK, English, dan Learning Agility) lengkap dengan pembahasan.",
    cover: "buku-contoh-soal-bumn-gratis.webp",
    price: 0,
    url: "https://lynk.id/gradeupstudio/4weyw4ede003",
  },
  {
    title:
      "Paket Perangkat Ajar Guru Kelas SD Kelas 1–6 Pembelajaran Mendalam Tahun Pelajaran 2026/2027 (372 Berkas)",
    detail: "Perangkat Guru • Kelas 1–6 SD • 2026/2027 • 372 berkas",
    description:
      "Paket perangkat ajar untuk guru kelas 1–6 SD dengan pendekatan Pembelajaran Mendalam tahun pelajaran 2026/2027: 372 berkas Word, Excel, dan PDF siap edit, siap membantu guru menyiapkan pembelajaran satu tahun pelajaran.",
    cover: "buku-paket-perangkat-ajar-guru-kelas-sd.webp",
    price: 69000,
    normalPrice: 199000,
    url: "https://lynk.id/gradeupstudio/ndeyy162pm0w",
    premiumBonus: true,
  },
];
