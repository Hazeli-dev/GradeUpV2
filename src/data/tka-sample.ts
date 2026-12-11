/**
 * 10 soal contoh Latihan TKA — Pecahan Senilai, Matematika Kelas 6.
 *
 * Dipakai halaman Latihan TKA bila bank soal belum punya soal TKA
 * (atau RPC `get_tka_practice_questions` belum tersedia karena migrasi
 * belum diterapkan). Komposisi mengikuti OneDumind: 10 soal satu
 * halaman, urutan menanjak 1–2 Level 1, 3–4 Level 2, 5–6 Level 3,
 * 7–8 Level 4, 9–10 Level 5, campuran 4 Pilihan Ganda + 3 Benar/Salah
 * + 3 Jawaban Ganda.
 *
 * Semua angka sudah diperiksa:
 *  - 2/4 = 1/2; 3/6 = 1/2; 2/3 = 4/6; 5/6 = 10/12; 3/5 = 6/10 (bukan 6/12);
 *  - 6/8 = 9/12 = 12/16 = 3/4; 6/12 = 1/2; 7/10 = 14/20; 5/8 = 15/24;
 *    4/9 = 12/27 (bukan 12/36 = 1/3); 10/12 = 15/18 = 20/24 = 5/6;
 *    25/36 bukan kelipatan 5/6; 9/12 = 18/24 = 12/16 = 3/4;
 *    12/16 bukan 2/3; 14/16 = 21/24 = 28/32 = 7/8; 35/48 bukan 7/8
 *    (7/8 dengan penyebut 48 adalah 42/48).
 */

import type { TkaQuestion } from "@/utils/complex-questions";

export const TKA_SAMPLE_TOPIC = "Pecahan Senilai";
export const TKA_SAMPLE_CATEGORY = "Matematika";
export const TKA_SAMPLE_GRADE = 6;

export const TKA_SAMPLE_QUESTIONS: TkaQuestion[] = [
  {
    id: "tka-contoh-01",
    category: "Matematika",
    grade: 6,
    question_text:
      "Pecahan yang senilai dengan 2/4 adalah ....",
    question_type: "pilihan_ganda",
    level: 1,
    indicator: "Menentukan pecahan senilai yang paling sederhana",
    options: [
      { id: "A", text: "1/3" },
      { id: "B", text: "1/2" },
      { id: "C", text: "2/3" },
      { id: "D", text: "3/4" },
    ],
    correct_answer: "B",
    correct_answers: null,
    statements: [],
    explanation:
      "2/4 disederhanakan dengan membagi pembilang dan penyebut dengan 2: 2 ÷ 2 = 1 dan 4 ÷ 2 = 2, jadi 2/4 = 1/2.",
  },
  {
    id: "tka-contoh-02",
    category: "Matematika",
    grade: 6,
    question_text:
      "Ibu memotong 3/6 bagian kue untuk ayah. Pecahan yang senilai dengan 3/6 adalah ....",
    question_type: "pilihan_ganda",
    level: 1,
    indicator: "Menentukan pecahan senilai dalam konteks sehari-hari",
    options: [
      { id: "A", text: "1/2" },
      { id: "B", text: "1/3" },
      { id: "C", text: "2/3" },
      { id: "D", text: "3/4" },
    ],
    correct_answer: "A",
    correct_answers: null,
    statements: [],
    explanation:
      "3/6 disederhanakan dengan membagi pembilang dan penyebut dengan 3: 3 ÷ 3 = 1 dan 6 ÷ 3 = 2, jadi 3/6 = 1/2.",
  },
  {
    id: "tka-contoh-03",
    category: "Matematika",
    grade: 6,
    question_text:
      "Perhatikan pernyataan berikut. Tentukan Benar atau Salah untuk setiap pernyataan.",
    question_type: "kompleks_benar_salah",
    level: 2,
    indicator: "Menilai kesenilaian dua pecahan",
    options: [],
    correct_answer: "B,B,S",
    correct_answers: ["Benar", "Benar", "Salah"],
    statements: [
      { id: "1", text: "2/3 senilai dengan 4/6." },
      { id: "2", text: "5/6 senilai dengan 10/12." },
      { id: "3", text: "3/5 senilai dengan 6/12." },
    ],
    explanation:
      "Pernyataan 1 Benar: 2/3 × 2/2 = 4/6. Pernyataan 2 Benar: 5/6 × 2/2 = 10/12. Pernyataan 3 Salah: 3/5 × 2/2 = 6/10, bukan 6/12 (6/12 = 1/2).",
  },
  {
    id: "tka-contoh-04",
    category: "Matematika",
    grade: 6,
    question_text:
      "Pilih semua pecahan yang senilai dengan 3/4.",
    question_type: "kompleks_jawaban_ganda",
    level: 2,
    indicator: "Menentukan semua pecahan yang senilai dengan pecahan tertentu",
    options: [
      { id: "A", text: "6/8" },
      { id: "B", text: "9/12" },
      { id: "C", text: "12/16" },
      { id: "D", text: "6/12" },
    ],
    correct_answer: "A,B,C",
    correct_answers: ["A", "B", "C"],
    statements: [],
    explanation:
      "6/8 = 3/4 (dibagi 2), 9/12 = 3/4 (dibagi 3), dan 12/16 = 3/4 (dibagi 4). Sementara 6/12 = 1/2, jadi bukan senilai 3/4.",
  },
  {
    id: "tka-contoh-05",
    category: "Matematika",
    grade: 6,
    question_text:
      "Pecahan 4/5 senilai dengan x/20. Nilai x adalah ....",
    question_type: "pilihan_ganda",
    level: 3,
    indicator: "Menentukan pembilang pecahan senilai",
    options: [
      { id: "A", text: "12" },
      { id: "B", text: "16" },
      { id: "C", text: "18" },
      { id: "D", text: "20" },
    ],
    correct_answer: "B",
    correct_answers: null,
    statements: [],
    explanation:
      "Penyebut berubah dari 5 menjadi 20, artinya dikali 4. Pembilang ikut dikali 4: 4 × 4 = 16, jadi x = 16 dan 4/5 = 16/20.",
  },
  {
    id: "tka-contoh-06",
    category: "Matematika",
    grade: 6,
    question_text:
      "Perhatikan pernyataan berikut. Tentukan Benar atau Salah untuk setiap pernyataan.",
    question_type: "kompleks_benar_salah",
    level: 3,
    indicator: "Menilai kesenilaian pecahan dengan penyebut berbeda",
    options: [],
    correct_answer: "B,B,S",
    correct_answers: ["Benar", "Benar", "Salah"],
    statements: [
      { id: "1", text: "7/10 senilai dengan 14/20." },
      { id: "2", text: "5/8 senilai dengan 15/24." },
      { id: "3", text: "4/9 senilai dengan 12/36." },
    ],
    explanation:
      "Pernyataan 1 Benar: 7/10 × 2/2 = 14/20. Pernyataan 2 Benar: 5/8 × 3/3 = 15/24. Pernyataan 3 Salah: 4/9 × 3/3 = 12/27, bukan 12/36 (12/36 = 1/3).",
  },
  {
    id: "tka-contoh-07",
    category: "Matematika",
    grade: 6,
    question_text:
      "Pilih semua pecahan yang senilai dengan 5/6.",
    question_type: "kompleks_jawaban_ganda",
    level: 4,
    indicator: "Menentukan semua pecahan yang senilai dengan pecahan tertentu",
    options: [
      { id: "A", text: "10/12" },
      { id: "B", text: "15/18" },
      { id: "C", text: "20/24" },
      { id: "D", text: "25/36" },
    ],
    correct_answer: "A,B,C",
    correct_answers: ["A", "B", "C"],
    statements: [],
    explanation:
      "10/12 = 5/6 (dibagi 2), 15/18 = 5/6 (dibagi 3), dan 20/24 = 5/6 (dibagi 4). Sementara 25/36 tidak bisa disederhanakan menjadi 5/6.",
  },
  {
    id: "tka-contoh-08",
    category: "Matematika",
    grade: 6,
    question_text:
      "Pecahan yang senilai dengan 2/3 dan berpenyebut 15 adalah ....",
    question_type: "pilihan_ganda",
    level: 4,
    indicator: "Menentukan pecahan senilai dengan penyebut tertentu",
    options: [
      { id: "A", text: "8/15" },
      { id: "B", text: "10/15" },
      { id: "C", text: "12/15" },
      { id: "D", text: "9/15" },
    ],
    correct_answer: "B",
    correct_answers: null,
    statements: [],
    explanation:
      "Penyebut berubah dari 3 menjadi 15, artinya dikali 5. Pembilang ikut dikali 5: 2 × 5 = 10, jadi pecahannya 10/15.",
  },
  {
    id: "tka-contoh-09",
    category: "Matematika",
    grade: 6,
    question_text:
      "Perhatikan pernyataan berikut. Tentukan Benar atau Salah untuk setiap pernyataan.",
    question_type: "kompleks_benar_salah",
    level: 5,
    indicator: "Menilai kesenilaian pecahan melalui penyederhanaan",
    options: [],
    correct_answer: "B,B,S",
    correct_answers: ["Benar", "Benar", "Salah"],
    statements: [
      { id: "1", text: "9/12 senilai dengan 3/4." },
      { id: "2", text: "18/24 senilai dengan 3/4." },
      { id: "3", text: "12/16 senilai dengan 2/3." },
    ],
    explanation:
      "Pernyataan 1 Benar: 9/12 dibagi 3 menjadi 3/4. Pernyataan 2 Benar: 18/24 dibagi 6 menjadi 3/4. Pernyataan 3 Salah: 12/16 dibagi 4 menjadi 3/4, bukan 2/3.",
  },
  {
    id: "tka-contoh-10",
    category: "Matematika",
    grade: 6,
    question_text:
      "Pilih semua pecahan yang senilai dengan 7/8.",
    question_type: "kompleks_jawaban_ganda",
    level: 5,
    indicator: "Menentukan semua pecahan yang senilai dengan pecahan tertentu",
    options: [
      { id: "A", text: "14/16" },
      { id: "B", text: "21/24" },
      { id: "C", text: "28/32" },
      { id: "D", text: "35/48" },
    ],
    correct_answer: "A,B,C",
    correct_answers: ["A", "B", "C"],
    statements: [],
    explanation:
      "14/16 = 7/8 (×2), 21/24 = 7/8 (×3), dan 28/32 = 7/8 (×4). Sementara 35/48 bukan 7/8 — 7/8 dengan penyebut 48 adalah 42/48.",
  },
];
