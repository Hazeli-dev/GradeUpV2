// ============================================================
// Registry topik TKA SMP dan SMA — DIREKONSILIASI dengan
// konten nyata yang sudah terbit di database (15 Desember
// 2026). Judul, urutan, kode topik, dan kelompok di berkas
// ini PERSIS mengikuti pelajaran kursus TKA SMP/SMA dan
// judul paket latihannya; jangan diubah tanpa mengubah
// konten database (atau sebaliknya) — judul paket adalah
// kunci lookup RPC `get_tka_latihan_set`.
//
// SMP (kelas 9): Matematika 23 topik (T01–T23, 4 elemen),
// Bahasa Indonesia 12 topik (B01–B12, teks informasi dan
// teks fiksi). SMA (kelas 12, mata uji wajib): Matematika
// 19 topik (M01–M19, 5 elemen), Bahasa Indonesia 12 topik
// (B01–B12), Bahasa Inggris 10 topik (E01–E10, 5 jenis teks).
// Kisi resmi: Perkaban 047/H/AN/2025 (SMP) dan
// 045/H/AN/2025 (SMA); ringkasan di
// gradeup/tka-smp-sma/kisi-resmi.md.
//
// Topik di sini sengaja TANPA `materi` terstruktur: materi
// SMP/SMA dibaca dari pelajaran kursus TKA di database
// (lihat materi-db.ts), sama seperti Bahasa Indonesia SD.
// JANGAN mengarang materi di berkas ini.
// ============================================================

import type { TkaTopic } from "./topics";


export const TKA_TOPIK_SMP_MATEMATIKA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "t01-bilangan-real-dan-perbandingan",
    judul: "Bilangan Real dan Perbandingan",
    kelompok: "Bilangan",
    deskripsi: "Perbandingan dan sifat bilangan bulat, rasional, dan irasional pada garis bilangan.",
  },
  {
    nomor: 2,
    slug: "t02-operasi-aritmetika-bilangan-real",
    judul: "Operasi Aritmetika Bilangan Real",
    kelompok: "Bilangan",
    deskripsi: "Operasi aritmetika bilangan real dalam konteks matematika dan keseharian.",
  },
  {
    nomor: 3,
    slug: "t03-bilangan-berpangkat-dan-bentuk-akar",
    judul: "Bilangan Berpangkat dan Bentuk Akar",
    kelompok: "Bilangan",
    deskripsi: "Bilangan berpangkat bulat dan bentuk akar beserta sifat operasinya.",
  },
  {
    nomor: 4,
    slug: "t04-notasi-ilmiah-dan-estimasi",
    judul: "Notasi Ilmiah dan Estimasi",
    kelompok: "Bilangan",
    deskripsi: "Notasi ilmiah dan estimasi hasil perhitungan.",
  },
  {
    nomor: 5,
    slug: "t05-faktorisasi-prima-fpb-dan-kpk",
    judul: "Faktorisasi Prima, FPB, dan KPK",
    kelompok: "Bilangan",
    deskripsi: "Faktorisasi prima serta penggunaannya untuk menentukan FPB dan KPK.",
  },
  {
    nomor: 6,
    slug: "t06-rasio-skala-dan-perbandingan",
    judul: "Rasio, Skala, dan Perbandingan",
    kelompok: "Bilangan",
    deskripsi: "Rasio, skala, proporsi, perbandingan senilai, dan perbandingan berbalik nilai.",
  },
  {
    nomor: 7,
    slug: "t07-bentuk-aljabar-dan-operasinya",
    judul: "Bentuk Aljabar dan Operasinya",
    kelompok: "Aljabar",
    deskripsi: "Bentuk aljabar, penyederhanaan, dan sifat operasinya.",
  },
  {
    nomor: 8,
    slug: "t08-persamaan-linear-satu-variabel",
    judul: "Persamaan Linear Satu Variabel",
    kelompok: "Aljabar",
    deskripsi: "Menyelesaikan persamaan linear satu variabel beserta masalah kontekstualnya.",
  },
  {
    nomor: 9,
    slug: "t09-pertidaksamaan-linear-satu-variabel",
    judul: "Pertidaksamaan Linear Satu Variabel",
    kelompok: "Aljabar",
    deskripsi: "Menyelesaikan pertidaksamaan linear satu variabel beserta masalah kontekstualnya.",
  },
  {
    nomor: 10,
    slug: "t10-sistem-persamaan-linear-dua-variabel",
    judul: "Sistem Persamaan Linear Dua Variabel",
    kelompok: "Aljabar",
    deskripsi: "Menyelesaikan sistem persamaan linear dua variabel dan menafsirkan hasilnya.",
  },
  {
    nomor: 11,
    slug: "t11-relasi-dan-fungsi",
    judul: "Relasi dan Fungsi",
    kelompok: "Aljabar",
    deskripsi: "Relasi dan fungsi: domain, kodomain, range, serta berbagai penyajiannya.",
  },
  {
    nomor: 12,
    slug: "t12-barisan-dan-deret-berhingga",
    judul: "Barisan dan Deret Berhingga",
    kelompok: "Aljabar",
    deskripsi: "Pola bilangan, barisan, dan deret berhingga dalam konteks matematika dan keseharian.",
  },
  {
    nomor: 13,
    slug: "t13-hubungan-antarsudut",
    judul: "Hubungan Antarsudut",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Sudut pada garis berpotongan, garis sejajar dipotong transversal, dan sudut segitiga.",
  },
  {
    nomor: 14,
    slug: "t14-teorema-pythagoras",
    judul: "Teorema Pythagoras",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Teorema Pythagoras dan penerapannya pada segitiga siku-siku.",
  },
  {
    nomor: 15,
    slug: "t15-kekongruenan-dan-kesebangunan",
    judul: "Kekongruenan dan Kesebangunan",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Kekongruenan dan kesebangunan bangun datar beserta perbandingan sisi-sisinya.",
  },
  {
    nomor: 16,
    slug: "t16-keliling-dan-luas-bangun-datar",
    judul: "Keliling dan Luas Bangun Datar",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Keliling dan luas bangun datar termasuk bangun gabungan.",
  },
  {
    nomor: 17,
    slug: "t17-lingkaran-busur-dan-juring",
    judul: "Lingkaran, Busur, dan Juring",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Keliling, luas, busur, dan juring lingkaran.",
  },
  {
    nomor: 18,
    slug: "t18-jaring-jaring-dan-luas-permukaan-bangun-ruang",
    judul: "Jaring-Jaring dan Luas Permukaan Bangun Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Jaring-jaring dan luas permukaan prisma, tabung, limas, dan kerucut.",
  },
  {
    nomor: 19,
    slug: "t19-transformasi-geometri",
    judul: "Transformasi Geometri",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Refleksi, translasi, rotasi, dan dilatasi pada bidang koordinat.",
  },
  {
    nomor: 20,
    slug: "t20-volume-bangun-ruang",
    judul: "Volume Bangun Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Volume prisma, limas, dan bola beserta masalah kontekstualnya.",
  },
  {
    nomor: 21,
    slug: "t21-penyajian-dan-interpretasi-data",
    judul: "Penyajian dan Interpretasi Data",
    kelompok: "Data dan Peluang",
    deskripsi: "Membaca dan menafsirkan diagram batang, diagram garis, diagram lingkaran, dan tabel.",
  },
  {
    nomor: 22,
    slug: "t22-mean-median-modus-dan-jangkauan",
    judul: "Mean, Median, Modus, dan Jangkauan",
    kelompok: "Data dan Peluang",
    deskripsi: "Mean, median, modus, dan jangkauan serta perbandingannya antarkelompok data.",
  },
  {
    nomor: 23,
    slug: "t23-peluang-dan-frekuensi-relatif",
    judul: "Peluang dan Frekuensi Relatif",
    kelompok: "Data dan Peluang",
    deskripsi: "Peluang dan frekuensi relatif kejadian tunggal.",
  },
];

export const TKA_TOPIK_SMP_BAHASA_INDONESIA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "b01-mangrove-benteng-alami-pesisir",
    judul: "Mangrove, Benteng Alami Pesisir",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Mangrove, Benteng Alami Pesisir”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 2,
    slug: "b02-bank-sampah-dan-kebiasaan-memilah",
    judul: "Bank Sampah dan Kebiasaan Memilah",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Bank Sampah dan Kebiasaan Memilah”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 3,
    slug: "b03-bijak-menghadapi-hoaks-di-media-sosial",
    judul: "Bijak Menghadapi Hoaks di Media Sosial",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Bijak Menghadapi Hoaks di Media Sosial”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 4,
    slug: "b04-panel-surya-di-atap-sekolah",
    judul: "Panel Surya di Atap Sekolah",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Panel Surya di Atap Sekolah”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 5,
    slug: "b05-tidur-cukup-untuk-remaja-sehat",
    judul: "Tidur Cukup untuk Remaja Sehat",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Tidur Cukup untuk Remaja Sehat”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 6,
    slug: "b06-cara-membuat-kompos-dari-sampah-dapur",
    judul: "Cara Membuat Kompos dari Sampah Dapur",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Cara Membuat Kompos dari Sampah Dapur”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 7,
    slug: "b07-sepatu-baru-untuk-lomba",
    judul: "Sepatu Baru untuk Lomba",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Sepatu Baru untuk Lomba”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 8,
    slug: "b08-jembatan-bambu-di-atas-sungai",
    judul: "Jembatan Bambu di Atas Sungai",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Jembatan Bambu di Atas Sungai”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 9,
    slug: "b09-puisi-pagi-di-sawah",
    judul: "Puisi: Pagi di Sawah",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Puisi: Pagi di Sawah”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 10,
    slug: "b10-latihan-terakhir-nadia",
    judul: "Latihan Terakhir Nadia",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Latihan Terakhir Nadia”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 11,
    slug: "b11-pohon-beringin-yang-berbicara",
    judul: "Pohon Beringin yang Berbicara",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Pohon Beringin yang Berbicara”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 12,
    slug: "b12-kotak-bekal-untuk-ayah",
    judul: "Kotak Bekal untuk Ayah",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Kotak Bekal untuk Ayah”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
];

export const TKA_TOPIK_SMA_MATEMATIKA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "m01-bilangan-real-dan-operasinya",
    judul: "Bilangan Real dan Operasinya",
    kelompok: "Bilangan",
    deskripsi: "Bilangan real dan operasinya dalam konteks matematika dan keseharian.",
  },
  {
    nomor: 2,
    slug: "m02-bilangan-berpangkat-bentuk-akar-dan-logaritma",
    judul: "Bilangan Berpangkat, Bentuk Akar, dan Logaritma",
    kelompok: "Bilangan",
    deskripsi: "Bilangan berpangkat, bentuk akar, dan logaritma beserta sifat-sifatnya.",
  },
  {
    nomor: 3,
    slug: "m03-barisan-dan-deret",
    judul: "Barisan dan Deret",
    kelompok: "Bilangan",
    deskripsi: "Barisan dan deret aritmetika dan geometri beserta penerapannya.",
  },
  {
    nomor: 4,
    slug: "m04-persen-dan-matematika-keuangan",
    judul: "Persen dan Matematika Keuangan",
    kelompok: "Bilangan",
    deskripsi: "Penerapan persen dalam bunga, diskon, dan penyusutan.",
  },
  {
    nomor: 5,
    slug: "m05-persamaan-dan-pertidaksamaan",
    judul: "Persamaan dan Pertidaksamaan",
    kelompok: "Aljabar",
    deskripsi: "Persamaan dan pertidaksamaan beserta penyelesaiannya.",
  },
  {
    nomor: 6,
    slug: "m06-sistem-persamaan-linear",
    judul: "Sistem Persamaan Linear",
    kelompok: "Aljabar",
    deskripsi: "Sistem persamaan linear dan penyelesaiannya dalam konteks masalah.",
  },
  {
    nomor: 7,
    slug: "m07-program-linear",
    judul: "Program Linear",
    kelompok: "Aljabar",
    deskripsi: "Model matematika, daerah penyelesaian, dan nilai optimum program linear.",
  },
  {
    nomor: 8,
    slug: "m08-fungsi-kuadrat",
    judul: "Fungsi Kuadrat",
    kelompok: "Aljabar",
    deskripsi: "Grafik, titik puncak, dan penerapan fungsi kuadrat.",
  },
  {
    nomor: 9,
    slug: "m09-komposisi-invers-dan-transformasi-fungsi",
    judul: "Komposisi, Invers, dan Transformasi Fungsi",
    kelompok: "Aljabar",
    deskripsi: "Komposisi, invers, dan transformasi fungsi beserta sifat-sifatnya.",
  },
  {
    nomor: 10,
    slug: "m10-luas-dan-volume-bangun-ruang",
    judul: "Luas dan Volume Bangun Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Luas permukaan dan volume bangun ruang.",
  },
  {
    nomor: 11,
    slug: "m11-lingkaran-busur-juring-dan-garis-singgung",
    judul: "Lingkaran: Busur, Juring, dan Garis Singgung",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Panjang busur, luas juring, dan garis singgung lingkaran.",
  },
  {
    nomor: 12,
    slug: "m12-jarak-dan-sudut-dalam-ruang",
    judul: "Jarak dan Sudut dalam Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Jarak dan sudut antara titik, garis, dan bidang dalam ruang.",
  },
  {
    nomor: 13,
    slug: "m13-statistika-pemusatan-letak-dan-sebaran-data",
    judul: "Statistika: Pemusatan, Letak, dan Sebaran Data",
    kelompok: "Data dan Peluang",
    deskripsi: "Ukuran pemusatan, letak, dan sebaran data, termasuk data berkelompok.",
  },
  {
    nomor: 14,
    slug: "m14-statistika-bivariat-korelasi-dan-regresi",
    judul: "Statistika Bivariat: Korelasi dan Regresi",
    kelompok: "Data dan Peluang",
    deskripsi: "Korelasi dan regresi linear pada data bivariat.",
  },
  {
    nomor: 15,
    slug: "m15-kaidah-pencacahan",
    judul: "Kaidah Pencacahan",
    kelompok: "Data dan Peluang",
    deskripsi: "Aturan penjumlahan dan perkalian, permutasi, dan kombinasi.",
  },
  {
    nomor: 16,
    slug: "m16-peluang-kejadian-majemuk-dan-bersyarat",
    judul: "Peluang Kejadian Majemuk dan Bersyarat",
    kelompok: "Data dan Peluang",
    deskripsi: "Peluang kejadian majemuk dan peluang bersyarat.",
  },
  {
    nomor: 17,
    slug: "m17-perbandingan-trigonometri-dan-sudut-istimewa",
    judul: "Perbandingan Trigonometri dan Sudut Istimewa",
    kelompok: "Trigonometri",
    deskripsi: "Perbandingan trigonometri segitiga siku-siku dan nilai sudut istimewa.",
  },
  {
    nomor: 18,
    slug: "m18-sudut-berelasi",
    judul: "Sudut Berelasi",
    kelompok: "Trigonometri",
    deskripsi: "Nilai perbandingan trigonometri sudut berelasi di berbagai kuadran.",
  },
  {
    nomor: 19,
    slug: "m19-aturan-sinus-dan-kosinus",
    judul: "Aturan Sinus dan Kosinus",
    kelompok: "Trigonometri",
    deskripsi: "Aturan sinus dan kosinus untuk menyelesaikan segitiga sembarang.",
  },
];

export const TKA_TOPIK_SMA_BAHASA_INDONESIA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "b01-mangrove-benteng-pesisir-nusantara",
    judul: "Mangrove, Benteng Pesisir Nusantara",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Mangrove, Benteng Pesisir Nusantara”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 2,
    slug: "b02-memahami-inflasi-dan-daya-beli",
    judul: "Memahami Inflasi dan Daya Beli",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Memahami Inflasi dan Daya Beli”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 3,
    slug: "b03-membuat-pupuk-organik-cair-dari-limbah-dapur",
    judul: "Membuat Pupuk Organik Cair dari Limbah Dapur",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Membuat Pupuk Organik Cair dari Limbah Dapur”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 4,
    slug: "b04-belajar-dengan-mengingat-kembali",
    judul: "Belajar dengan Mengingat Kembali",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Belajar dengan Mengingat Kembali”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 5,
    slug: "b05-dua-wajah-transportasi-kota",
    judul: "Dua Wajah Transportasi Kota",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Dua Wajah Transportasi Kota”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 6,
    slug: "b06-kecerdasan-buatan-di-ruang-kelas",
    judul: "Kecerdasan Buatan di Ruang Kelas",
    kelompok: "Teks Informasi",
    deskripsi: "Membaca teks informasi “Kecerdasan Buatan di Ruang Kelas”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 7,
    slug: "b07-surat-untuk-ibu-di-seberang-laut",
    judul: "Surat untuk Ibu di Seberang Laut",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Surat untuk Ibu di Seberang Laut”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 8,
    slug: "b08-kedai-kopi-di-ujung-gang",
    judul: "Kedai Kopi di Ujung Gang",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Kedai Kopi di Ujung Gang”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 9,
    slug: "b09-jam-dinding-yang-berhenti",
    judul: "Jam Dinding yang Berhenti",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Jam Dinding yang Berhenti”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 10,
    slug: "b10-kota-yang-kehilangan-bayangannya",
    judul: "Kota yang Kehilangan Bayangannya",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Kota yang Kehilangan Bayangannya”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 11,
    slug: "b11-hujan-di-bulan-terakhir-sekolah",
    judul: "Hujan di Bulan Terakhir Sekolah",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Hujan di Bulan Terakhir Sekolah”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 12,
    slug: "b12-rapat-di-balai-warga",
    judul: "Rapat di Balai Warga",
    kelompok: "Teks Fiksi",
    deskripsi: "Membaca teks fiksi “Rapat di Balai Warga”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
];

export const TKA_TOPIK_SMA_BAHASA_INGGRIS: TkaTopic[] = [
  {
    nomor: 1,
    slug: "e01-the-old-library-on-the-hill",
    judul: "The Old Library on the Hill",
    kelompok: "Descriptive Text",
    deskripsi: "Membaca teks descriptive text “The Old Library on the Hill”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 2,
    slug: "e02-a-remarkable-teacher",
    judul: "A Remarkable Teacher",
    kelompok: "Descriptive Text",
    deskripsi: "Membaca teks descriptive text “A Remarkable Teacher”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 3,
    slug: "e03-our-trip-to-the-mangrove-forest",
    judul: "Our Trip to the Mangrove Forest",
    kelompok: "Recount Text",
    deskripsi: "Membaca teks recount text “Our Trip to the Mangrove Forest”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 4,
    slug: "e04-the-night-the-lights-went-out",
    judul: "The Night the Lights Went Out",
    kelompok: "Recount Text",
    deskripsi: "Membaca teks recount text “The Night the Lights Went Out”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 5,
    slug: "e05-the-fisherman-and-the-talking-shell",
    judul: "The Fisherman and the Talking Shell",
    kelompok: "Narrative Text",
    deskripsi: "Membaca teks narrative text “The Fisherman and the Talking Shell”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 6,
    slug: "e06-sari-and-the-last-train",
    judul: "Sari and the Last Train",
    kelompok: "Narrative Text",
    deskripsi: "Membaca teks narrative text “Sari and the Last Train”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 7,
    slug: "e07-how-to-make-a-simple-water-filter",
    judul: "How to Make a Simple Water Filter",
    kelompok: "Procedure Text",
    deskripsi: "Membaca teks procedure text “How to Make a Simple Water Filter”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 8,
    slug: "e08-preparing-for-a-job-interview",
    judul: "Preparing for a Job Interview",
    kelompok: "Procedure Text",
    deskripsi: "Membaca teks procedure text “Preparing for a Job Interview”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 9,
    slug: "e09-why-students-should-read-every-day",
    judul: "Why Students Should Read Every Day",
    kelompok: "Analytical Exposition",
    deskripsi: "Membaca teks analytical exposition “Why Students Should Read Every Day”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
  {
    nomor: 10,
    slug: "e10-public-transport-deserves-priority",
    judul: "Public Transport Deserves Priority",
    kelompok: "Analytical Exposition",
    deskripsi: "Membaca teks analytical exposition “Public Transport Deserves Priority”: pemahaman tekstual, inferensial, serta evaluasi dan apresiasi.",
  },
];
