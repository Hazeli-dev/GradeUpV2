// ============================================================
// Seed contoh latihan TKA — revisi komposisi 2026-12-11.
// Satu set lengkap 15 soal (Matematika, Topik 1 Pecahan
// Senilai, level Mudah) sebagai bukti jalan komponen kuis:
// 5 Pilihan Ganda + 5 Benar/Salah + 5 Jawaban Ganda, level
// angka 1-2 menanjak di dalam set. Semua jawaban sudah
// diperiksa kebenarannya (kali silang / FPB).
//
// Topik, mapel & level lain: `getTkaLatihanStatus`
// mengembalikan status "belum-tersedia" dan halaman latihan
// menampilkan status "soal sedang disiapkan". Set yang
// komposisinya salah (bukan 15 soal 5/5/5) mengembalikan
// status "komposisi-salah" beserta rincian kekurangannya —
// halaman TIDAK menampilkan kuisnya sampai diperbaiki.
// Tahap 2 (migrasi konten) mengisi `questions` di database
// (lihat `TkaQuestion` / `fromDbQuestion` di topics.ts);
// halaman latihan tinggal mengganti sumber ini dengan
// hasil query + `validasiKomposisiLatihan`.
// ============================================================

import {
  validasiKomposisiLatihan,
  type TkaLevelLatihan,
  type TkaQuestion,
  type TkaSubject,
} from "./topics";

const LATIHAN_CONTOH: Record<string, TkaQuestion[]> = {
  "matematika-pecahan-senilai-mudah": [
    // ---- Level 1 (6 soal) ----
    {
      id: "tka-matematika-mudah-t01-q01",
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
      id: "tka-matematika-mudah-t01-q02",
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
      id: "tka-matematika-mudah-t01-q03",
      level: 1,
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
      id: "tka-matematika-mudah-t01-q04",
      level: 1,
      question_type: "kompleks_benar_salah",
      indicator: "Menilai kebenaran pasangan pecahan senilai",
      text: "Nilai kebenaran pasangan pecahan berikut! (Benar = kedua pecahan senilai, Salah = tidak senilai)",
      statements: [
        { id: "1", text: "1/4 = 2/8" },
        { id: "2", text: "2/5 = 4/10" },
        { id: "3", text: "3/4 = 6/9" },
      ],
      correct_answers: ["Benar", "Benar", "Salah"],
      correct_answer: "B,B,S",
      explanation:
        "1/4 = 2/8 benar (pembilang dan penyebut dikali 2). 2/5 = 4/10 benar (dikali 2). 3/4 = 6/9 salah: 6/9 = 2/3 (dibagi 3), sedangkan 3/4 = 0,75.",
    },
    {
      id: "tka-matematika-mudah-t01-q05",
      level: 1,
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
      id: "tka-matematika-mudah-t01-q06",
      level: 1,
      question_type: "kompleks_jawaban_ganda",
      indicator: "Memilih semua pecahan yang senilai dengan pecahan yang diberikan",
      text: "Pilih semua pecahan yang senilai dengan 1/4! (boleh lebih dari satu jawaban)",
      options: [
        { id: "A", text: "2/8" },
        { id: "B", text: "3/12" },
        { id: "C", text: "4/16" },
        { id: "D", text: "2/6" },
      ],
      correct_answers: ["A", "B", "C"],
      correct_answer: "A,B,C",
      explanation:
        "2/8 = 1/4 (dibagi 2), 3/12 = 1/4 (dibagi 3), 4/16 = 1/4 (dibagi 4). Sedangkan 2/6 = 1/3, tidak sama dengan 1/4.",
    },
    // ---- Level 2 (9 soal) ----
    {
      id: "tka-matematika-mudah-t01-q07",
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
      id: "tka-matematika-mudah-t01-q08",
      level: 2,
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
      id: "tka-matematika-mudah-t01-q09",
      level: 2,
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
      id: "tka-matematika-mudah-t01-q10",
      level: 2,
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
      id: "tka-matematika-mudah-t01-q11",
      level: 2,
      question_type: "kompleks_benar_salah",
      indicator: "Menilai kebenaran pernyataan tentang penyederhanaan pecahan",
      text: "Nilai kebenaran pernyataan berikut!",
      statements: [
        { id: "1", text: "Bentuk paling sederhana dari 8/12 adalah 2/3" },
        { id: "2", text: "Bentuk paling sederhana dari 9/15 adalah 2/3" },
        { id: "3", text: "10/25 = 2/5" },
      ],
      correct_answers: ["Benar", "Salah", "Benar"],
      correct_answer: "B,S,B",
      explanation:
        "8/12 = 2/3 benar (FPB 4). 9/15 = 2/3 salah: 9/15 = 3/5 (FPB 3). 10/25 = 2/5 benar (FPB 5).",
    },
    {
      id: "tka-matematika-mudah-t01-q12",
      level: 2,
      question_type: "kompleks_benar_salah",
      indicator: "Menilai kebenaran pasangan pecahan senilai",
      text: "Nilai kebenaran pasangan pecahan berikut! (Benar = kedua pecahan senilai, Salah = tidak senilai)",
      statements: [
        { id: "1", text: "4/6 = 2/3" },
        { id: "2", text: "7/10 = 14/20" },
        { id: "3", text: "5/6 = 10/14" },
      ],
      correct_answers: ["Benar", "Benar", "Salah"],
      correct_answer: "B,B,S",
      explanation:
        "4/6 = 2/3 benar (dibagi 2). 7/10 = 14/20 benar (pembilang dan penyebut dikali 2). 5/6 = 10/14 salah: 10/14 = 5/7 (dibagi 2), sedangkan 5/6 = 0,833.",
    },
    {
      id: "tka-matematika-mudah-t01-q13",
      level: 2,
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
    {
      id: "tka-matematika-mudah-t01-q14",
      level: 2,
      question_type: "kompleks_jawaban_ganda",
      indicator: "Memilih semua pecahan yang senilai dengan pecahan yang diberikan",
      text: "Pilih semua pecahan yang senilai dengan 3/5! (boleh lebih dari satu jawaban)",
      options: [
        { id: "A", text: "6/10" },
        { id: "B", text: "9/15" },
        { id: "C", text: "12/20" },
        { id: "D", text: "7/10" },
      ],
      correct_answers: ["A", "B", "C"],
      correct_answer: "A,B,C",
      explanation:
        "6/10 = 3/5 (dibagi 2), 9/15 = 3/5 (dibagi 3), 12/20 = 3/5 (dibagi 4). Sedangkan 7/10 = 0,7, tidak sama dengan 3/5 = 0,6.",
    },
    {
      id: "tka-matematika-mudah-t01-q15",
      level: 2,
      question_type: "kompleks_jawaban_ganda",
      indicator: "Memilih semua bentuk pecahan yang senilai dengan nilai tertentu",
      text: "Pilih semua pecahan yang senilai dengan 0,5! (boleh lebih dari satu jawaban)",
      options: [
        { id: "A", text: "1/2" },
        { id: "B", text: "2/4" },
        { id: "C", text: "5/10" },
        { id: "D", text: "3/5" },
      ],
      correct_answers: ["A", "B", "C"],
      correct_answer: "A,B,C",
      explanation:
        "0,5 = 1/2. 2/4 = 1/2 (dibagi 2) dan 5/10 = 1/2 (dibagi 5). Sedangkan 3/5 = 0,6, tidak sama dengan 0,5.",
    },
  ],
};

export type LatihanStatus =
  | { status: "tersedia"; questions: TkaQuestion[] }
  | { status: "belum-tersedia" }
  | {
      status: "komposisi-salah";
      questions: TkaQuestion[];
      errors: string[];
    };

/**
 * Mengambil 15 soal latihan untuk satu topik, satu mapel, satu
 * level — lengkap dengan statusnya. "tersedia" hanya bila
 * komposisi tepat 5/5/5 (divalidasi di sini, bukan di halaman).
 */
export function getTkaLatihanStatus(
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): LatihanStatus {
  const questions = LATIHAN_CONTOH[`${mapel}-${topicSlug}-${level}`];
  if (!questions) return { status: "belum-tersedia" };
  const hasil = validasiKomposisiLatihan(questions);
  if (!hasil.ok) {
    return { status: "komposisi-salah", questions, errors: hasil.errors };
  }
  return { status: "tersedia", questions };
}

/**
 * Mengambil 15 soal latihan (atau `null` bila belum tersedia
 * atau komposisinya salah). Untuk rincian status, pakai
 * `getTkaLatihanStatus`.
 */
export function getTkaLatihan(
  mapel: TkaSubject,
  topicSlug: string,
  level: TkaLevelLatihan
): TkaQuestion[] | null {
  const hasil = getTkaLatihanStatus(mapel, topicSlug, level);
  return hasil.status === "tersedia" ? hasil.questions : null;
}

/** Kunci set latihan contoh yang tersedia pada tahap ini. */
export function getTkaLatihanTersedia(): string[] {
  return Object.keys(LATIHAN_CONTOH);
}
