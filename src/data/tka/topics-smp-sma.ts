// ============================================================
// Registry topik TKA SMP dan SMA — disusun dari elemen/kisi
// resmi Pusmendik (Perkaban 047/H/AN/2025 untuk SMP dan
// 045/H/AN/2025 untuk SMA; ringkasan di
// gradeup/tka-smp-sma/kisi-resmi.md).
//
// SMP (kelas 9): Matematika 20 topik (4 elemen), Bahasa
// Indonesia 10 topik (3 kompetensi membaca).
// SMA (kelas 12, mata uji wajib): Matematika 20 topik
// (5 elemen), Bahasa Indonesia 10 topik, Bahasa Inggris
// 10 topik (3 kompetensi membaca, teks B1/A2).
//
// Topik di sini sengaja TANPA `materi` terstruktur: materi
// SMP/SMA belum ditulis, halaman materi menampilkan status
// jujur "sedang disiapkan" sampai tim materi menerbitkannya.
// Latihan/tryout tampil "belum tersedia" sampai paketnya
// terbit di database (judul kanonis di latihan-db.ts /
// docs/tka-smp-sma.md). JANGAN mengarang materi di berkas ini.
// ============================================================

import type { TkaTopic } from "./topics";

export const TKA_TOPIK_SMP_MATEMATIKA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "bilangan-real-dan-perbandingan",
    judul: "Bilangan Real dan Perbandingan",
    kelompok: "Bilangan",
    deskripsi: "Perbandingan dan sifat bilangan bulat, rasional, irasional, berpangkat bulat, akar, dan notasi ilmiah.",
  },
  {
    nomor: 2,
    slug: "operasi-bilangan-dan-estimasi",
    judul: "Operasi Bilangan dan Estimasi",
    kelompok: "Bilangan",
    deskripsi: "Operasi aritmetika bilangan real dan estimasi hasil perhitungan dalam konteks keseharian.",
  },
  {
    nomor: 3,
    slug: "faktorisasi-prima",
    judul: "Faktorisasi Prima",
    kelompok: "Bilangan",
    deskripsi: "Faktorisasi prima serta penggunaannya untuk menentukan faktor dan kelipatan persekutuan.",
  },
  {
    nomor: 4,
    slug: "rasio-skala-dan-laju-perubahan",
    judul: "Rasio, Skala, dan Laju Perubahan",
    kelompok: "Bilangan",
    deskripsi: "Rasio, skala, proporsi, dan laju perubahan pada masalah matematika dan keseharian.",
  },
  {
    nomor: 5,
    slug: "perbandingan-senilai-dan-berbalik-nilai",
    judul: "Perbandingan Senilai dan Berbalik Nilai",
    kelompok: "Bilangan",
    deskripsi: "Membedakan dan menyelesaikan masalah perbandingan senilai dan berbalik nilai.",
  },
  {
    nomor: 6,
    slug: "bentuk-aljabar",
    judul: "Bentuk Aljabar dan Sifat Operasinya",
    kelompok: "Aljabar",
    deskripsi: "Bentuk aljabar, penyederhanaan, dan sifat operasi pada bentuk aljabar.",
  },
  {
    nomor: 7,
    slug: "persamaan-dan-pertidaksamaan-linear-satu-variabel",
    judul: "Persamaan dan Pertidaksamaan Linear Satu Variabel",
    kelompok: "Aljabar",
    deskripsi: "Menyelesaikan persamaan dan pertidaksamaan linear satu variabel beserta masalah kontekstualnya.",
  },
  {
    nomor: 8,
    slug: "sistem-persamaan-linear-dua-variabel",
    judul: "Sistem Persamaan Linear Dua Variabel",
    kelompok: "Aljabar",
    deskripsi: "Menyelesaikan sistem persamaan linear dua variabel dan menafsirkan hasilnya.",
  },
  {
    nomor: 9,
    slug: "relasi-dan-fungsi",
    judul: "Relasi dan Fungsi",
    kelompok: "Aljabar",
    deskripsi: "Relasi dan fungsi: domain, kodomain, range, serta berbagai penyajiannya.",
  },
  {
    nomor: 10,
    slug: "barisan-dan-deret",
    judul: "Barisan dan Deret Berhingga",
    kelompok: "Aljabar",
    deskripsi: "Pola bilangan, barisan, dan deret berhingga dalam konteks matematika dan keseharian.",
  },
  {
    nomor: 11,
    slug: "hubungan-antarsudut",
    judul: "Hubungan Antarsudut",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Sudut pada garis berpotongan, garis sejajar dipotong transversal, dan sudut segitiga.",
  },
  {
    nomor: 12,
    slug: "teorema-pythagoras",
    judul: "Teorema Pythagoras",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Teorema Pythagoras dan penerapannya pada segitiga siku-siku.",
  },
  {
    nomor: 13,
    slug: "kekongruenan-dan-kesebangunan",
    judul: "Kekongruenan dan Kesebangunan",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Kekongruenan dan kesebangunan bangun datar beserta perbandingan sisi-sisinya.",
  },
  {
    nomor: 14,
    slug: "jaring-jaring-bangun-ruang",
    judul: "Jaring-Jaring Bangun Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Jaring-jaring prisma, tabung, limas, dan kerucut.",
  },
  {
    nomor: 15,
    slug: "transformasi-geometri",
    judul: "Transformasi Geometri Tunggal",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Refleksi, translasi, rotasi, dan dilatasi pada bidang koordinat.",
  },
  {
    nomor: 16,
    slug: "keliling-dan-luas-bangun-datar",
    judul: "Keliling dan Luas Bangun Datar",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Keliling dan luas bangun datar termasuk lingkaran dan bangun gabungan.",
  },
  {
    nomor: 17,
    slug: "volume-bangun-ruang",
    judul: "Volume Bangun Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Volume prisma, limas, dan bola beserta masalah kontekstualnya.",
  },
  {
    nomor: 18,
    slug: "penyajian-dan-interpretasi-data",
    judul: "Penyajian dan Interpretasi Data",
    kelompok: "Data dan Peluang",
    deskripsi: "Membaca dan menafsirkan diagram batang, diagram garis, diagram lingkaran, dan tabel.",
  },
  {
    nomor: 19,
    slug: "ukuran-pemusatan-dan-penyebaran",
    judul: "Ukuran Pemusatan dan Penyebaran Data",
    kelompok: "Data dan Peluang",
    deskripsi: "Mean, median, modus, dan jangkauan serta perbandingannya antarkelompok data.",
  },
  {
    nomor: 20,
    slug: "peluang-dan-frekuensi-relatif",
    judul: "Peluang dan Frekuensi Relatif",
    kelompok: "Data dan Peluang",
    deskripsi: "Peluang dan frekuensi relatif kejadian tunggal.",
  },
];

export const TKA_TOPIK_SMP_BAHASA_INDONESIA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "istilah-dalam-teks",
    judul: "Mengidentifikasi Istilah dalam Teks",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Mengidentifikasi penggunaan istilah dalam teks informasi dan teks fiksi.",
  },
  {
    nomor: 2,
    slug: "informasi-penting-tersurat",
    judul: "Mengidentifikasi Informasi Penting Tersurat",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Mengidentifikasi objek, latar, dan informasi penting yang tersurat berdasarkan kosakata teks.",
  },
  {
    nomor: 3,
    slug: "kerangka-dan-bagan-teks",
    judul: "Menyusun Kerangka dan Bagan Teks",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Menyusun kerangka atau bagan dari bagian-bagian penting teks.",
  },
  {
    nomor: 4,
    slug: "ide-pokok-dan-gagasan-pendukung",
    judul: "Menyimpulkan Ide Pokok dan Gagasan Pendukung",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan ide pokok dan gagasan pendukung dalam dan antarteks.",
  },
  {
    nomor: 5,
    slug: "tokoh-peristiwa-latar-dan-nilai",
    judul: "Tokoh, Peristiwa, Latar, dan Nilai",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan tokoh, peristiwa, latar, dan nilai dalam teks fiksi.",
  },
  {
    nomor: 6,
    slug: "hubungan-antarperistiwa-dan-prediksi",
    judul: "Hubungan Antarperistiwa dan Prediksi",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menjelaskan kelogisan hubungan antarperistiwa atau antargagasan dan memprediksi peristiwa berikutnya.",
  },
  {
    nomor: 7,
    slug: "bahasa-kias-dan-citraan",
    judul: "Bahasa Kias dan Citraan",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menjelaskan bahasa kias dan citraan dalam teks fiksi.",
  },
  {
    nomor: 8,
    slug: "relevansi-dengan-kehidupan-sehari-hari",
    judul: "Menilai Relevansi dengan Kehidupan Sehari-Hari",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menilai relevansi peristiwa dalam teks dengan kehidupan sehari-hari.",
  },
  {
    nomor: 9,
    slug: "membandingkan-antarteks",
    judul: "Membandingkan Dua Teks",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menilai kesesuaian dan keakuratan unsur, kebahasaan, atau isi berdasarkan perbandingan antarteks.",
  },
  {
    nomor: 10,
    slug: "respons-emosional-terhadap-teks-fiksi",
    judul: "Respons Emosional terhadap Teks Fiksi",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menyimpulkan respons emosional terhadap unsur-unsur teks fiksi.",
  },
];

export const TKA_TOPIK_SMA_MATEMATIKA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "bilangan-berpangkat-dan-bentuk-akar",
    judul: "Bilangan Berpangkat dan Bentuk Akar",
    kelompok: "Bilangan",
    deskripsi: "Bilangan real dan operasinya, bilangan berpangkat, dan bentuk akar.",
  },
  {
    nomor: 2,
    slug: "logaritma",
    judul: "Logaritma",
    kelompok: "Bilangan",
    deskripsi: "Sifat-sifat logaritma dan penerapannya dalam perhitungan.",
  },
  {
    nomor: 3,
    slug: "barisan-dan-deret",
    judul: "Barisan dan Deret",
    kelompok: "Bilangan",
    deskripsi: "Barisan dan deret aritmetika dan geometri beserta penerapannya.",
  },
  {
    nomor: 4,
    slug: "matematika-keuangan",
    judul: "Matematika Keuangan",
    kelompok: "Bilangan",
    deskripsi: "Penerapan persen dalam bunga, diskon, dan penyusutan.",
  },
  {
    nomor: 5,
    slug: "persamaan-dan-pertidaksamaan",
    judul: "Persamaan dan Pertidaksamaan",
    kelompok: "Aljabar",
    deskripsi: "Persamaan dan pertidaksamaan beserta penyelesaiannya.",
  },
  {
    nomor: 6,
    slug: "sistem-persamaan-linear",
    judul: "Sistem Persamaan Linear",
    kelompok: "Aljabar",
    deskripsi: "Sistem persamaan linear dan penyelesaiannya dalam konteks masalah.",
  },
  {
    nomor: 7,
    slug: "program-linear",
    judul: "Program Linear",
    kelompok: "Aljabar",
    deskripsi: "Model matematika, daerah penyelesaian, dan nilai optimum program linear.",
  },
  {
    nomor: 8,
    slug: "fungsi-kuadrat",
    judul: "Fungsi Kuadrat",
    kelompok: "Aljabar",
    deskripsi: "Grafik, titik puncak, dan penerapan fungsi kuadrat.",
  },
  {
    nomor: 9,
    slug: "komposisi-dan-invers-fungsi",
    judul: "Komposisi dan Invers Fungsi",
    kelompok: "Aljabar",
    deskripsi: "Komposisi fungsi dan invers fungsi beserta sifat-sifatnya.",
  },
  {
    nomor: 10,
    slug: "transformasi-fungsi",
    judul: "Transformasi Fungsi",
    kelompok: "Aljabar",
    deskripsi: "Translasi, refleksi, dilatasi, dan rotasi grafik fungsi.",
  },
  {
    nomor: 11,
    slug: "luas-dan-volume-bangun-ruang",
    judul: "Luas dan Volume Bangun Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Luas permukaan dan volume bangun ruang.",
  },
  {
    nomor: 12,
    slug: "lingkaran-busur-juring-dan-garis-singgung",
    judul: "Lingkaran: Busur, Juring, dan Garis Singgung",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Panjang busur, luas juring, dan garis singgung lingkaran.",
  },
  {
    nomor: 13,
    slug: "jarak-dan-sudut-dalam-ruang",
    judul: "Jarak dan Sudut dalam Ruang",
    kelompok: "Geometri dan Pengukuran",
    deskripsi: "Jarak dan sudut antara titik, garis, dan bidang dalam ruang.",
  },
  {
    nomor: 14,
    slug: "data-berkelompok",
    judul: "Ukuran Pemusatan, Letak, dan Sebaran Data Berkelompok",
    kelompok: "Data dan Peluang",
    deskripsi: "Ukuran pemusatan, letak, dan sebaran pada data berkelompok.",
  },
  {
    nomor: 15,
    slug: "statistika-bivariat",
    judul: "Statistika Bivariat: Korelasi dan Regresi",
    kelompok: "Data dan Peluang",
    deskripsi: "Korelasi dan regresi linear pada data bivariat.",
  },
  {
    nomor: 16,
    slug: "kaidah-pencacahan",
    judul: "Kaidah Pencacahan",
    kelompok: "Data dan Peluang",
    deskripsi: "Aturan penjumlahan dan perkalian, permutasi, dan kombinasi.",
  },
  {
    nomor: 17,
    slug: "peluang-kejadian-majemuk-dan-bersyarat",
    judul: "Peluang Kejadian Majemuk dan Bersyarat",
    kelompok: "Data dan Peluang",
    deskripsi: "Peluang kejadian majemuk dan peluang bersyarat.",
  },
  {
    nomor: 18,
    slug: "perbandingan-trigonometri-dan-sudut-istimewa",
    judul: "Perbandingan Trigonometri dan Sudut Istimewa",
    kelompok: "Trigonometri",
    deskripsi: "Perbandingan trigonometri segitiga siku-siku dan nilai sudut istimewa.",
  },
  {
    nomor: 19,
    slug: "sudut-berelasi",
    judul: "Sudut Berelasi",
    kelompok: "Trigonometri",
    deskripsi: "Nilai perbandingan trigonometri sudut berelasi di berbagai kuadran.",
  },
  {
    nomor: 20,
    slug: "aturan-sinus-dan-kosinus",
    judul: "Aturan Sinus dan Kosinus",
    kelompok: "Trigonometri",
    deskripsi: "Aturan sinus dan kosinus untuk menyelesaikan segitiga sembarang.",
  },
];

export const TKA_TOPIK_SMA_BAHASA_INDONESIA: TkaTopic[] = [
  {
    nomor: 1,
    slug: "kata-serapan-dan-istilah",
    judul: "Mengidentifikasi Kata Serapan dan Istilah",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Mengidentifikasi kata serapan, istilah, latar, karakter, dan fenomena berdasarkan kosakata teks.",
  },
  {
    nomor: 2,
    slug: "informasi-tersurat-teks-kompleks",
    judul: "Informasi Tersurat dalam Teks Kompleks",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Mengidentifikasi informasi penting tersurat dalam teks informasi tunggal dan jamak.",
  },
  {
    nomor: 3,
    slug: "kerangka-dan-bagan-teks-kompleks",
    judul: "Kerangka dan Bagan Teks Kompleks",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Menyusun kerangka atau bagan dari bagian penting teks informasi dan teks fiksi.",
  },
  {
    nomor: 4,
    slug: "ide-pokok-teks-informasi",
    judul: "Ide Pokok dan Gagasan Teks Informasi",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan ide pokok dan gagasan pendukung teks informasi konteks lokal, nasional, dan global.",
  },
  {
    nomor: 5,
    slug: "tokoh-konflik-dan-nilai",
    judul: "Tokoh, Konflik, dan Nilai dalam Teks Fiksi",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan tokoh, konflik, latar, dan nilai dalam teks fiksi realisme maupun absurd.",
  },
  {
    nomor: 6,
    slug: "hubungan-makna-antarparagraf",
    judul: "Hubungan Makna Antarkalimat dan Antarparagraf",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menjelaskan hubungan makna antarkalimat dan antarparagraf, termasuk konjungsi pertentangan dan sebab-akibat.",
  },
  {
    nomor: 7,
    slug: "memprediksi-lanjutan-teks",
    judul: "Memprediksi Lanjutan Teks",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Memprediksi kelanjutan peristiwa atau gagasan berdasarkan isi teks.",
  },
  {
    nomor: 8,
    slug: "keakuratan-dan-kecukupan-informasi",
    judul: "Menilai Keakuratan dan Kecukupan Informasi",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menilai keakuratan, kecukupan, dan kesesuaian informasi serta ketepatan bahasa teks.",
  },
  {
    nomor: 9,
    slug: "relevansi-teks-dengan-kehidupan",
    judul: "Menilai Relevansi Teks dengan Kehidupan",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menilai relevansi isi teks dengan kehidupan sehari-hari.",
  },
  {
    nomor: 10,
    slug: "respons-terhadap-puisi-prosa-drama",
    judul: "Respons terhadap Puisi, Prosa, dan Drama",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menyimpulkan respons emosional terhadap puisi, prosa, dan drama.",
  },
];

export const TKA_TOPIK_SMA_BAHASA_INGGRIS: TkaTopic[] = [
  {
    nomor: 1,
    slug: "descriptive-text-explicit-information",
    judul: "Descriptive Text: Informasi Eksplisit",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Menemukan informasi eksplisit dalam teks descriptive.",
  },
  {
    nomor: 2,
    slug: "recount-text-urutan-peristiwa",
    judul: "Recount Text: Urutan Peristiwa",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Mengidentifikasi urutan kejadian dan informasi tersurat dalam teks recount.",
  },
  {
    nomor: 3,
    slug: "procedure-text-langkah",
    judul: "Procedure Text: Langkah dan Tujuan",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Mengklasifikasi langkah, bahan, dan tujuan dalam teks procedure.",
  },
  {
    nomor: 4,
    slug: "meringkas-dan-mensintesis-teks",
    judul: "Meringkas dan Mensintesis Teks",
    kelompok: "Pemahaman Tekstual",
    deskripsi: "Membuat kerangka, meringkas, dan mensintesis isi teks berbahasa Inggris.",
  },
  {
    nomor: 5,
    slug: "narrative-text-tokoh-dan-pesan-moral",
    judul: "Narrative Text: Tokoh dan Pesan Moral",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan karakter tokoh, pesan moral, dan memprediksi akhir cerita narrative.",
  },
  {
    nomor: 6,
    slug: "ide-pokok-dan-tujuan-penulis",
    judul: "Ide Pokok dan Tujuan Penulis",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan topik, ide pokok, tujuan, dan target pembaca teks.",
  },
  {
    nomor: 7,
    slug: "sebab-akibat-dan-perbandingan",
    judul: "Sebab-Akibat dan Perbandingan",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan hubungan sebab-akibat dan perbandingan antarbagian teks.",
  },
  {
    nomor: 8,
    slug: "analytical-exposition-argumen",
    judul: "Analytical Exposition: Argumen Penulis",
    kelompok: "Pemahaman Inferensial",
    deskripsi: "Menyimpulkan argumen dan detail pendukung dalam teks analytical exposition.",
  },
  {
    nomor: 9,
    slug: "fakta-opini-dan-validitas",
    judul: "Fakta, Opini, dan Validitas Informasi",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menilai fakta dan opini serta kecukupan dan validitas informasi teks.",
  },
  {
    nomor: 10,
    slug: "menanggapi-isi-teks",
    judul: "Menanggapi Isi Teks",
    kelompok: "Evaluasi dan Apresiasi",
    deskripsi: "Menilai kesesuaian isi teks dan memberikan tanggapan terhadap teks.",
  },
];
