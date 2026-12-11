// ============================================================
// Seed contoh latihan TKA — Tahap 1 (UI).
// Satu set lengkap 10 soal (Topik 1 Pecahan Senilai, Paket 1)
// sebagai bukti jalan komponen kuis: 3 format soal, level 1-5
// menanjak, indikator, dan pembahasan per soal. Semua jawaban
// sudah diperiksa kebenarannya (kali silang / FPB).
//
// Topik & paket lain: `getTkaLatihan` mengembalikan `null` dan
// halaman latihan menampilkan status "soal sedang disiapkan".
// Tahap 2 (migrasi konten) mengisi `questions` di database
// (lihat `TkaQuestion` / `fromDbQuestion` di topics.ts); halaman
// latihan tinggal mengganti sumber ini dengan hasil query.
// ============================================================

import type { TkaPaket, TkaQuestion } from "./topics";

const LATIHAN_CONTOH: Record<string, TkaQuestion[]> = {
  "1-pecahan-senilai": [
    {
      id: "tka-p1-t01-q01",
      level: 1,
      question_type: "pilihan_ganda",
      indicator: "Mengidentifikasi pecahan yang senilai dengan pecahan yang diberikan",
      text: "Pecahan yang senilai dengan 1/2 adalah …",
      options: [
        { id: "A", text: "1/3" },
        { id: "B", text: "2/4" },
        { id: "C", text: "2/3" },
        { id: "D", text: "3/5" },
      ],
      correct_answer: "B",
      explanation:
        "Kalikan pembilang dan penyebut 1/2 dengan 2: 1 × 2 = 2 dan 2 × 2 = 4, jadi 1/2 = 2/4. Periksa dengan kali silang: 1 × 4 = 4 dan 2 × 2 = 4.",
    },
    {
      id: "tka-p1-t01-q02",
      level: 1,
      question_type: "pilihan_ganda",
      indicator: "Menyederhanakan pecahan ke bentuk paling sederhana",
      text: "Bentuk paling sederhana dari 6/8 adalah …",
      options: [
        { id: "A", text: "3/4" },
        { id: "B", text: "2/3" },
        { id: "C", text: "6/4" },
        { id: "D", text: "1/2" },
      ],
      correct_answer: "A",
      explanation:
        "FPB dari 6 dan 8 adalah 2. Bagi pembilang dan penyebut dengan 2: 6 ÷ 2 = 3 dan 8 ÷ 2 = 4, jadi 6/8 = 3/4.",
    },
    {
      id: "tka-p1-t01-q03",
      level: 2,
      question_type: "pilihan_ganda",
      indicator: "Menentukan pecahan senilai dengan mengalikan pembilang dan penyebut",
      text: "Ibu memotong kue menjadi 10 bagian sama besar dan Dina mengambil 4 bagian. Pecahan yang senilai dengan bagian Dina adalah …",
      options: [
        { id: "A", text: "1/5" },
        { id: "B", text: "2/5" },
        { id: "C", text: "4/5" },
        { id: "D", text: "2/3" },
      ],
      correct_answer: "B",
      explanation:
        "Dina mengambil 4/10. Sederhanakan dengan membagi pembilang dan penyebut dengan FPB-nya, 2: 4 ÷ 2 = 2 dan 10 ÷ 2 = 5, jadi 4/10 = 2/5.",
    },
    {
      id: "tka-p1-t01-q04",
      level: 2,
      question_type: "kompleks_benar_salah",
      indicator: "Menilai kebenaran pasangan pecahan senilai",
      text: "Nilai kebenaran pasangan pecahan berikut! (Benar = kedua pecahan senilai, Salah = tidak senilai)",
      statements: [
        { id: "1", text: "2/3 = 4/6" },
        { id: "2", text: "3/5 = 6/12" },
        { id: "3", text: "5/8 = 10/16" },
      ],
      correct_answers: ["Benar", "Salah", "Benar"],
      correct_answer: "B,S,B",
      explanation:
        "2/3 = 4/6 benar (kali silang 2 × 6 = 3 × 4 = 12). 3/5 = 6/12 salah: 6/12 = 1/2, sedangkan 3/5 = 0,6. 5/8 = 10/16 benar (pembilang dan penyebut dikali 2).",
    },
    {
      id: "tka-p1-t01-q05",
      level: 3,
      question_type: "pilihan_ganda",
      indicator: "Menentukan pembilang yang hilang pada pecahan senilai",
      text: "Nilai n agar 3/4 = n/20 adalah …",
      options: [
        { id: "A", text: "12" },
        { id: "B", text: "15" },
        { id: "C", text: "16" },
        { id: "D", text: "18" },
      ],
      correct_answer: "B",
      explanation:
        "Penyebut berubah dari 4 menjadi 20, artinya dikali 5. Pembilang harus dikali 5 juga: 3 × 5 = 15, jadi n = 15. Periksa: 3 × 20 = 60 dan 4 × 15 = 60.",
    },
    {
      id: "tka-p1-t01-q06",
      level: 3,
      question_type: "kompleks_jawaban_ganda",
      indicator: "Memilih semua pecahan yang senilai dengan pecahan yang diberikan",
      text: "Pilih semua pecahan yang senilai dengan 2/3! (boleh lebih dari satu jawaban)",
      options: [
        { id: "A", text: "4/6" },
        { id: "B", text: "6/9" },
        { id: "C", text: "8/12" },
        { id: "D", text: "5/8" },
      ],
      correct_answers: ["A", "B", "C"],
      correct_answer: "A,B,C",
      explanation:
        "4/6 = 2/3 (dibagi 2), 6/9 = 2/3 (dibagi 3), 8/12 = 2/3 (dibagi 4). Sedangkan 5/8 tidak senilai: kali silang 2 × 8 = 16 dan 3 × 5 = 15, tidak sama.",
    },
    {
      id: "tka-p1-t01-q07",
      level: 4,
      question_type: "pilihan_ganda",
      indicator: "Menyelesaikan soal cerita yang melibatkan pecahan senilai",
      text: "Sebuah perpustakaan mempunyai 240 buku. Sebanyak 3/8 dari buku itu adalah buku cerita. Banyak buku cerita yang senilai dengan 90/240 adalah …",
      options: [
        { id: "A", text: "60 buku" },
        { id: "B", text: "80 buku" },
        { id: "C", text: "90 buku" },
        { id: "D", text: "120 buku" },
      ],
      correct_answer: "C",
      explanation:
        "3/8 × 240 = 90 buku. Pecahan 90/240 disederhanakan dengan FPB 30: 90 ÷ 30 = 3 dan 240 ÷ 30 = 8, jadi 90/240 = 3/8. Banyak buku cerita adalah 90 buku.",
    },
    {
      id: "tka-p1-t01-q08",
      level: 4,
      question_type: "kompleks_benar_salah",
      indicator: "Menilai kebenaran pernyataan tentang penyederhanaan pecahan",
      text: "Nilai kebenaran pernyataan berikut!",
      statements: [
        { id: "1", text: "Bentuk paling sederhana dari 12/18 adalah 2/3" },
        { id: "2", text: "Bentuk paling sederhana dari 15/25 adalah 3/4" },
        { id: "3", text: "Bentuk paling sederhana dari 24/36 adalah 2/3" },
      ],
      correct_answers: ["Benar", "Salah", "Benar"],
      correct_answer: "B,S,B",
      explanation:
        "12/18 = 2/3 benar (FPB 6). 15/25 = 3/4 salah: 15/25 = 3/5 (FPB 5). 24/36 = 2/3 benar (FPB 12).",
    },
    {
      id: "tka-p1-t01-q09",
      level: 5,
      question_type: "pilihan_ganda",
      indicator: "Menentukan pecahan senilai dalam soal cerita dua langkah",
      text: "Toko menjual 5/6 kg gula kepada Sinta dan 10/12 kg gula kepada Budi. Pernyataan yang benar adalah …",
      options: [
        { id: "A", text: "Sinta membeli gula lebih banyak daripada Budi" },
        { id: "B", text: "Budi membeli gula lebih banyak daripada Sinta" },
        { id: "C", text: "Sinta dan Budi membeli gula sama banyak" },
        { id: "D", text: "Selisih gula mereka adalah 5/12 kg" },
      ],
      correct_answer: "C",
      explanation:
        "10/12 disederhanakan dengan FPB 2: 10 ÷ 2 = 5 dan 12 ÷ 2 = 6, jadi 10/12 = 5/6. Sinta dan Budi membeli gula sama banyak, yaitu 5/6 kg.",
    },
    {
      id: "tka-p1-t01-q10",
      level: 5,
      question_type: "kompleks_jawaban_ganda",
      indicator: "Memilih semua bentuk pecahan yang senilai dengan nilai tertentu",
      text: "Pilih semua pecahan yang senilai dengan 0,75! (boleh lebih dari satu jawaban)",
      options: [
        { id: "A", text: "3/4" },
        { id: "B", text: "6/8" },
        { id: "C", text: "9/12" },
        { id: "D", text: "7/10" },
      ],
      correct_answers: ["A", "B", "C"],
      correct_answer: "A,B,C",
      explanation:
        "0,75 = 75/100 = 3/4. 6/8 = 3/4 (dibagi 2) dan 9/12 = 3/4 (dibagi 3). Sedangkan 7/10 = 0,7, tidak sama dengan 0,75.",
    },
  ],
};

/**
 * Mengambil 10 soal latihan untuk satu topik di satu paket.
 * Mengembalikan `null` bila soal topik itu belum tersedia —
 * halaman latihan menampilkan status "sedang disiapkan".
 */
export function getTkaLatihan(
  paket: TkaPaket,
  topicSlug: string
): TkaQuestion[] | null {
  const questions = LATIHAN_CONTOH[`${paket}-${topicSlug}`];
  return questions && questions.length === 10 ? questions : null;
}

/** Jumlah set latihan contoh yang tersedia pada tahap ini. */
export function getTkaLatihanTersedia(): string[] {
  return Object.keys(LATIHAN_CONTOH);
}
