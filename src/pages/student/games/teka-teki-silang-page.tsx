import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Eraser,
  Grid3x3,
  Lightbulb,
  Play,
  RotateCcw,
  Timer,
  Trophy,
} from "lucide-react";
import { awardGameXp } from "@/services/game-xp.service";

/* ------------------------------------------------------------------ */
/* Teka-Teki Silang — isi kotak-kotak dari petunjuk.                    */
/* Grid dirancang tetap (bukan acak): setiap kata ditulis langsung      */
/* di kode beserta posisinya, dan semua persilangan sudah diverifikasi  */
/* berbagi huruf yang sama (daftar kata + bukti silang ada di PR).      */
/* Semua jawaban huruf besar A–Z saja, tanpa spasi dan tanpa tanda baca.*/
/* ------------------------------------------------------------------ */

type PuzzleId = "hewan" | "matematika" | "bahasa" | "tubuh" | "makanan" | "geografi" | "sains" | "profesi" | "olahraga" | "kendaraan" | "tanaman" | "pakaian" | "sekolah" | "inggris";
type Phase = "menu" | "playing" | "finished";
type Dir = "across" | "down";

type RawWord = {
  answer: string;
  clue: string;
  row: number;
  col: number;
  dir: Dir;
};

type Word = RawWord & { number: number };

type Puzzle = {
  id: PuzzleId;
  title: string;
  difficulty: string;
  description: string;
  rows: number;
  cols: number;
  words: RawWord[];
};

const MAX_HINTS = 3;

const PUZZLES: Puzzle[] = [
  {
    id: "hewan",
    title: "Dunia Hewan",
    difficulty: "Mudah",
    description: "Kenali hewan-hewan di sekitarmu lewat petunjuknya.",
    rows: 8,
    cols: 8,
    words: [
      {
        answer: "IKAN",
        clue: "Hewan yang hidup di air dan bernapas dengan insang",
        row: 0,
        col: 6,
        dir: "down",
      },
      {
        answer: "GAJAH",
        clue: "Hewan besar berbelalai panjang dan bertelinga lebar",
        row: 1,
        col: 0,
        dir: "down",
      },
      {
        answer: "KUCING",
        clue: "Hewan peliharaan yang suka mengeong",
        row: 2,
        col: 3,
        dir: "down",
      },
      {
        answer: "BURUNG",
        clue: "Hewan bersayap yang bisa terbang",
        row: 3,
        col: 2,
        dir: "across",
      },
      {
        answer: "ULAR",
        clue: "Hewan melata tak berkaki yang mendesis",
        row: 3,
        col: 5,
        dir: "down",
      },
      {
        answer: "HARIMAU",
        clue: "Kucing besar belang oranye yang hidup di hutan",
        row: 5,
        col: 0,
        dir: "across",
      },
      {
        answer: "SINGA",
        clue: "Raja hutan yang jantan berambut lebat",
        row: 7,
        col: 0,
        dir: "across",
      },
    ],
  },
  {
    id: "matematika",
    title: "Matematika",
    difficulty: "Sedang",
    description: "Bangun datar dan operasi hitung dalam satu teka-teki.",
    rows: 10,
    cols: 10,
    words: [
      {
        answer: "PERSEGI",
        clue: "Bangun datar bersisi empat sama panjang",
        row: 0,
        col: 3,
        dir: "down",
      },
      {
        answer: "ANGKA",
        clue: "Simbol untuk menyatakan bilangan, contohnya 1, 2, 3",
        row: 1,
        col: 5,
        dir: "across",
      },
      {
        answer: "KURANG",
        clue: "Operasi hitung pengurangan, lambangnya −",
        row: 1,
        col: 8,
        dir: "down",
      },
      {
        answer: "SEGITIGA",
        clue: "Bangun datar bersisi tiga",
        row: 2,
        col: 1,
        dir: "down",
      },
      {
        answer: "TAMBAH",
        clue: "Operasi hitung penjumlahan, lambangnya +",
        row: 4,
        col: 5,
        dir: "down",
      },
      {
        answer: "LINGKARAN",
        clue: "Bangun datar tanpa sudut, semua titiknya sama jauh dari pusat",
        row: 5,
        col: 0,
        dir: "across",
      },
      {
        answer: "BAGI",
        clue: "Operasi hitung pembagian, lambangnya ÷",
        row: 8,
        col: 4,
        dir: "across",
      },
      {
        answer: "KALI",
        clue: "Operasi hitung perkalian, lambangnya ×",
        row: 9,
        col: 0,
        dir: "across",
      },
    ],
  },
  {
    id: "bahasa",
    title: "Bahasa Indonesia",
    difficulty: "Sedang",
    description: "Kosakata Bahasa Indonesia: kata, kalimat, dan karya sastra.",
    rows: 9,
    cols: 9,
    words: [
      {
        answer: "MEMBACA",
        clue: "Kegiatan memahami tulisan",
        row: 0,
        col: 1,
        dir: "down",
      },
      {
        answer: "PUISI",
        clue: "Karya sastra yang terikat bait dan rima",
        row: 0,
        col: 3,
        dir: "down",
      },
      {
        answer: "MENULIS",
        clue: "Kegiatan merangkai huruf menjadi kata dan kalimat",
        row: 1,
        col: 0,
        dir: "across",
      },
      {
        answer: "BAHASA",
        clue: "Alat komunikasi manusia, contohnya Bahasa Indonesia",
        row: 3,
        col: 5,
        dir: "down",
      },
      {
        answer: "KALIMAT",
        clue: "Rangkaian kata yang memiliki arti lengkap",
        row: 4,
        col: 0,
        dir: "across",
      },
      {
        answer: "KAMUS",
        clue: "Buku kumpulan kata beserta artinya",
        row: 6,
        col: 4,
        dir: "across",
      },
      {
        answer: "CERITA",
        clue: "Karangan yang menceritakan suatu peristiwa",
        row: 8,
        col: 0,
        dir: "across",
      },
    ],
  },  {
    id: "tubuh",
    title: "Tubuh Manusia",
    difficulty: "Mudah",
    description: "Kenali bagian-bagian tubuhmu.",
    rows: 10,
    cols: 10,
    words: [
      {
        answer: "JANTUNG",
        clue: "Organ di dalam dada yang memompa darah ke seluruh tubuh",
        row: 5,
        col: 1,
        dir: "across",
      },
      {
        answer: "TELINGA",
        clue: "Bagian tubuh yang dipakai untuk mendengar",
        row: 0,
        col: 7,
        dir: "down",
      },
      {
        answer: "HIDUNG",
        clue: "Bagian tubuh yang dipakai untuk mencium bau dan bernapas",
        row: 1,
        col: 3,
        dir: "down",
      },
      {
        answer: "TULANG",
        clue: "Bagian tubuh yang keras dan menyusun rangka",
        row: 4,
        col: 5,
        dir: "down",
      },
      {
        answer: "KULIT",
        clue: "Lapisan terluar tubuh yang melindungi bagian dalam",
        row: 2,
        col: 5,
        dir: "across",
      },
      {
        answer: "GIGI",
        clue: "Bagian di dalam mulut yang dipakai untuk mengunyah makanan",
        row: 2,
        col: 0,
        dir: "across",
      },
      {
        answer: "MATA",
        clue: "Bagian tubuh yang dipakai untuk melihat",
        row: 0,
        col: 5,
        dir: "across",
      },
      {
        answer: "OTAK",
        clue: "Bagian tubuh di dalam kepala yang berfungsi untuk berpikir",
        row: 1,
        col: 9,
        dir: "down",
      },
    ],
  },
  {
    id: "makanan",
    title: "Buah & Makanan",
    difficulty: "Mudah",
    description: "Buah-buahan dan makanan sehari-hari.",
    rows: 10,
    cols: 10,
    words: [
      {
        answer: "ANGGUR",
        clue: "Buah kecil bulat yang tumbuh bergerombol",
        row: 5,
        col: 2,
        dir: "across",
      },
      {
        answer: "MANGGA",
        clue: "Buah berkulit hijau kekuningan, dagingnya manis dan harum",
        row: 1,
        col: 5,
        dir: "down",
      },
      {
        answer: "PEPAYA",
        clue: "Buah besar berkulit hijau, dagingnya oranye dan manis",
        row: 2,
        col: 0,
        dir: "across",
      },
      {
        answer: "PISANG",
        clue: "Buah berkulit kuning yang tumbuh berkelompok dalam satu tandan",
        row: 2,
        col: 2,
        dir: "down",
      },
      {
        answer: "JERUK",
        clue: "Buah bulat berkulit oranye dengan rasa asam manis",
        row: 3,
        col: 7,
        dir: "down",
      },
      {
        answer: "MELON",
        clue: "Buah besar berkulit hijau dengan daging manis dan berair",
        row: 1,
        col: 5,
        dir: "across",
      },
      {
        answer: "NANAS",
        clue: "Buah berkulit kasar berduri dengan mahkota daun di atasnya",
        row: 1,
        col: 9,
        dir: "down",
      },
      {
        answer: "APEL",
        clue: "Buah bulat berwarna merah atau hijau, rasanya manis",
        row: 1,
        col: 0,
        dir: "down",
      },
    ],
  },
  {
    id: "geografi",
    title: "Geografi Indonesia",
    difficulty: "Sedang",
    description: "Pulau, gunung, dan laut di Indonesia.",
    rows: 9,
    cols: 9,
    words: [
      {
        answer: "GUNUNG",
        clue: "Bukit yang sangat tinggi dan besar",
        row: 4,
        col: 0,
        dir: "across",
      },
      {
        answer: "PANTAI",
        clue: "Tepi laut tempat pasir bertemu air",
        row: 2,
        col: 4,
        dir: "down",
      },
      {
        answer: "SUNGAI",
        clue: "Aliran air yang panjang dan mengalir ke laut",
        row: 1,
        col: 0,
        dir: "down",
      },
      {
        answer: "DANAU",
        clue: "Genangan air tawar yang luas dan dikelilingi daratan",
        row: 6,
        col: 3,
        dir: "across",
      },
      {
        answer: "PAPUA",
        clue: "Pulau besar di ujung timur Indonesia",
        row: 2,
        col: 4,
        dir: "across",
      },
      {
        answer: "BALI",
        clue: "Pulau di Indonesia yang terkenal dengan pantainya yang indah",
        row: 1,
        col: 8,
        dir: "down",
      },
      {
        answer: "JAWA",
        clue: "Pulau di Indonesia tempat berdirinya kota Jakarta",
        row: 5,
        col: 6,
        dir: "down",
      },
      {
        answer: "LAUT",
        clue: "Perairan asin yang sangat luas",
        row: 8,
        col: 5,
        dir: "across",
      },
    ],
  },
  {
    id: "sains",
    title: "Sains & Alam",
    difficulty: "Sedang",
    description: "Matahari, hujan, angin, dan alam sekitar.",
    rows: 9,
    cols: 9,
    words: [
      {
        answer: "MATAHARI",
        clue: "Bintang yang menjadi pusat tata surya dan memberi cahaya ke Bumi",
        row: 4,
        col: 0,
        dir: "across",
      },
      {
        answer: "BINTANG",
        clue: "Benda langit yang bersinar di langit malam",
        row: 0,
        col: 1,
        dir: "down",
      },
      {
        answer: "ANGIN",
        clue: "Udara yang bergerak",
        row: 1,
        col: 7,
        dir: "down",
      },
      {
        answer: "BULAN",
        clue: "Benda langit yang mengelilingi Bumi dan tampak bersinar di malam hari",
        row: 2,
        col: 3,
        dir: "across",
      },
      {
        answer: "HUJAN",
        clue: "Air yang jatuh dari awan ke bumi",
        row: 4,
        col: 4,
        dir: "down",
      },
      {
        answer: "AWAN",
        clue: "Gumpalan uap air di langit",
        row: 8,
        col: 1,
        dir: "across",
      },
      {
        answer: "BUMI",
        clue: "Planet tempat kita tinggal",
        row: 0,
        col: 1,
        dir: "across",
      },
      {
        answer: "API",
        clue: "Nyala panas yang muncul saat benda terbakar",
        row: 7,
        col: 4,
        dir: "across",
      },
    ],
  },
  {
    id: "profesi",
    title: "Profesi",
    difficulty: "Mudah",
    description: "Pekerjaan orang-orang di sekitar kita.",
    rows: 10,
    cols: 10,
    words: [
      {
        answer: "NELAYAN",
        clue: "Orang yang mencari ikan di laut",
        row: 3,
        col: 3,
        dir: "across",
      },
      {
        answer: "PETANI",
        clue: "Orang yang menanam padi dan sayur di sawah",
        row: 0,
        col: 6,
        dir: "down",
      },
      {
        answer: "POLISI",
        clue: "Petugas yang menjaga keamanan dan ketertiban",
        row: 5,
        col: 3,
        dir: "across",
      },
      {
        answer: "DOKTER",
        clue: "Orang yang memeriksa dan mengobati orang sakit",
        row: 1,
        col: 2,
        dir: "across",
      },
      {
        answer: "PILOT",
        clue: "Orang yang menerbangkan pesawat",
        row: 5,
        col: 3,
        dir: "down",
      },
      {
        answer: "SOPIR",
        clue: "Orang yang mengemudikan mobil atau bus",
        row: 5,
        col: 7,
        dir: "down",
      },
      {
        answer: "GURU",
        clue: "Orang yang mengajar di sekolah",
        row: 9,
        col: 5,
        dir: "across",
      },
      {
        answer: "KOKI",
        clue: "Orang yang memasak di dapur restoran",
        row: 6,
        col: 0,
        dir: "across",
      },
    ],
  },
  {
    id: "olahraga",
    title: "Olahraga",
    difficulty: "Mudah",
    description: "Cabang olahraga yang seru dimainkan.",
    rows: 9,
    cols: 10,
    words: [
      {
        answer: "RENANG",
        clue: "Bergerak di dalam air dengan tangan dan kaki",
        row: 3,
        col: 6,
        dir: "down",
      },
      {
        answer: "BASKET",
        clue: "Olahraga memasukkan bola ke dalam keranjang",
        row: 4,
        col: 2,
        dir: "across",
      },
      {
        answer: "TENIS",
        clue: "Olahraga yang dimainkan dengan raket dan bola kecil",
        row: 0,
        col: 4,
        dir: "down",
      },
      {
        answer: "CATUR",
        clue: "Permainan papan dengan bidak raja dan ratu",
        row: 0,
        col: 2,
        dir: "across",
      },
      {
        answer: "LARI",
        clue: "Bergerak cepat dengan kedua kaki",
        row: 6,
        col: 5,
        dir: "across",
      },
      {
        answer: "BOLA",
        clue: "Benda bulat yang dipakai dalam permainan sepak bola",
        row: 4,
        col: 2,
        dir: "down",
      },
      {
        answer: "GOLF",
        clue: "Olahraga memukul bola kecil ke dalam lubang dengan stik",
        row: 8,
        col: 6,
        dir: "across",
      },
      {
        answer: "VOLI",
        clue: "Olahraga bola yang dimainkan dengan tangan di atas net",
        row: 6,
        col: 0,
        dir: "across",
      },
    ],
  },
  {
    id: "kendaraan",
    title: "Kendaraan",
    difficulty: "Mudah",
    description: "Alat transportasi di darat, laut, dan udara.",
    rows: 9,
    cols: 10,
    words: [
      {
        answer: "PESAWAT",
        clue: "Kendaraan yang terbang di udara",
        row: 2,
        col: 7,
        dir: "down",
      },
      {
        answer: "KERETA",
        clue: "Kendaraan panjang yang berjalan di atas rel",
        row: 3,
        col: 4,
        dir: "across",
      },
      {
        answer: "SEPEDA",
        clue: "Kendaraan roda dua yang dikayuh",
        row: 5,
        col: 2,
        dir: "across",
      },
      {
        answer: "KAPAL",
        clue: "Kendaraan besar yang berlayar di laut",
        row: 3,
        col: 4,
        dir: "down",
      },
      {
        answer: "MOBIL",
        clue: "Kendaraan beroda empat yang berjalan di jalan raya",
        row: 7,
        col: 0,
        dir: "across",
      },
      {
        answer: "MOTOR",
        clue: "Kendaraan beroda dua yang bermesin",
        row: 8,
        col: 5,
        dir: "across",
      },
      {
        answer: "BECAK",
        clue: "Kendaraan roda tiga yang dikayuh",
        row: 0,
        col: 9,
        dir: "down",
      },
      {
        answer: "BUS",
        clue: "Kendaraan besar untuk mengangkut banyak penumpang",
        row: 3,
        col: 2,
        dir: "down",
      },
    ],
  },
  {
    id: "tanaman",
    title: "Tanaman",
    difficulty: "Mudah",
    description: "Tanaman dan bunga di sekitar kita.",
    rows: 10,
    cols: 10,
    words: [
      {
        answer: "KELAPA",
        clue: "Pohon tinggi berbuah bulat dengan air di dalamnya",
        row: 4,
        col: 3,
        dir: "down",
      },
      {
        answer: "KAKTUS",
        clue: "Tanaman berduri yang tahan hidup di tempat kering",
        row: 4,
        col: 1,
        dir: "across",
      },
      {
        answer: "MELATI",
        clue: "Bunga putih kecil yang harum, bunga nasional Indonesia",
        row: 9,
        col: 0,
        dir: "across",
      },
      {
        answer: "JAGUNG",
        clue: "Tanaman dengan tongkol berisi biji kuning",
        row: 7,
        col: 2,
        dir: "across",
      },
      {
        answer: "BAMBU",
        clue: "Tanaman berbatang ruas yang tumbuh tinggi",
        row: 0,
        col: 5,
        dir: "down",
      },
      {
        answer: "MAWAR",
        clue: "Bunga berduri yang harum dan indah",
        row: 2,
        col: 5,
        dir: "across",
      },
      {
        answer: "PADI",
        clue: "Tanaman yang menghasilkan beras",
        row: 1,
        col: 8,
        dir: "down",
      },
      {
        answer: "TEBU",
        clue: "Tanaman berbatang manis penghasil gula",
        row: 0,
        col: 3,
        dir: "across",
      },
    ],
  },
  {
    id: "pakaian",
    title: "Pakaian",
    difficulty: "Mudah",
    description: "Pakaian yang kita pakai sehari-hari.",
    rows: 10,
    cols: 10,
    words: [
      {
        answer: "SARUNG",
        clue: "Kain panjang yang dipakai melilit pinggang",
        row: 3,
        col: 4,
        dir: "across",
      },
      {
        answer: "CELANA",
        clue: "Pakaian yang dipakai di kaki",
        row: 0,
        col: 5,
        dir: "down",
      },
      {
        answer: "KEMEJA",
        clue: "Baju berkancing yang dipakai untuk acara resmi",
        row: 5,
        col: 0,
        dir: "across",
      },
      {
        answer: "SEPATU",
        clue: "Alas kaki yang dipakai untuk berjalan",
        row: 4,
        col: 1,
        dir: "down",
      },
      {
        answer: "JAKET",
        clue: "Pakaian luar untuk menghangatkan badan",
        row: 5,
        col: 4,
        dir: "down",
      },
      {
        answer: "BAJU",
        clue: "Pakaian yang dipakai di badan bagian atas",
        row: 0,
        col: 7,
        dir: "down",
      },
      {
        answer: "TOPI",
        clue: "Penutup kepala dari kain",
        row: 9,
        col: 4,
        dir: "across",
      },
      {
        answer: "KAOS",
        clue: "Baju santai berlengan pendek dari kain tipis",
        row: 7,
        col: 4,
        dir: "across",
      },
    ],
  },
  {
    id: "sekolah",
    title: "Sekolah",
    difficulty: "Mudah",
    description: "Benda-benda di sekolah.",
    rows: 9,
    cols: 10,
    words: [
      {
        answer: "PENSIL",
        clue: "Alat tulis yang dipakai untuk menulis dan menggambar",
        row: 3,
        col: 4,
        dir: "down",
      },
      {
        answer: "KURSI",
        clue: "Tempat duduk di kelas",
        row: 7,
        col: 0,
        dir: "across",
      },
      {
        answer: "PAPAN",
        clue: "Papan tulis tempat guru menulis pelajaran",
        row: 3,
        col: 4,
        dir: "across",
      },
      {
        answer: "RAPOR",
        clue: "Laporan hasil belajar siswa di sekolah",
        row: 3,
        col: 2,
        dir: "down",
      },
      {
        answer: "KELAS",
        clue: "Ruangan tempat siswa belajar di sekolah",
        row: 0,
        col: 7,
        dir: "down",
      },
      {
        answer: "MEJA",
        clue: "Perabot datar untuk menulis dan meletakkan buku",
        row: 1,
        col: 6,
        dir: "across",
      },
      {
        answer: "BUKU",
        clue: "Benda berisi tulisan untuk dibaca dan belajar",
        row: 5,
        col: 0,
        dir: "down",
      },
      {
        answer: "TAS",
        clue: "Wadah untuk membawa buku ke sekolah",
        row: 0,
        col: 9,
        dir: "down",
      },
    ],
  },
  {
    id: "inggris",
    title: "Bahasa Inggris",
    difficulty: "Sedang",
    description: "Kata-kata dasar Bahasa Inggris.",
    rows: 10,
    cols: 9,
    words: [
      {
        answer: "SUN",
        clue: "Bahasa Inggris dari matahari",
        row: 3,
        col: 4,
        dir: "across",
      },
      {
        answer: "STAR",
        clue: "Bahasa Inggris dari bintang",
        row: 3,
        col: 4,
        dir: "down",
      },
      {
        answer: "LION",
        clue: "Bahasa Inggris dari singa",
        row: 0,
        col: 6,
        dir: "down",
      },
      {
        answer: "BIRD",
        clue: "Bahasa Inggris dari burung",
        row: 6,
        col: 2,
        dir: "across",
      },
      {
        answer: "BOOK",
        clue: "Bahasa Inggris dari buku",
        row: 6,
        col: 2,
        dir: "down",
      },
      {
        answer: "MOON",
        clue: "Bahasa Inggris dari bulan",
        row: 8,
        col: 0,
        dir: "across",
      },
      {
        answer: "DOG",
        clue: "Bahasa Inggris dari anjing",
        row: 6,
        col: 5,
        dir: "down",
      },
      {
        answer: "FISH",
        clue: "Bahasa Inggris dari ikan",
        row: 1,
        col: 5,
        dir: "across",
      },
    ],
  },
];

const KEYBOARD_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

const keyOf = (r: number, c: number) => `${r},${c}`;

function buildSolution(puzzle: Puzzle): Record<string, string> {
  const solution: Record<string, string> = {};
  puzzle.words.forEach((w) => {
    for (let i = 0; i < w.answer.length; i++) {
      const r = w.row + (w.dir === "down" ? i : 0);
      const c = w.col + (w.dir === "across" ? i : 0);
      solution[keyOf(r, c)] = w.answer[i];
    }
  });
  return solution;
}

/** Penomoran gaya TTS: pindai baris demi baris, beri nomor pada kotak awal kata. */
function buildNumberedWords(
  puzzle: Puzzle,
  solution: Record<string, string>,
): { words: Word[]; numberAt: Record<string, number> } {
  const has = (r: number, c: number) => solution[keyOf(r, c)] !== undefined;
  let n = 0;
  const numberAt: Record<string, number> = {};
  for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
      if (!has(r, c)) continue;
      const startsAcross = !has(r, c - 1) && has(r, c + 1);
      const startsDown = !has(r - 1, c) && has(r + 1, c);
      if (startsAcross || startsDown) {
        n += 1;
        numberAt[keyOf(r, c)] = n;
      }
    }
  }
  const words = puzzle.words.map((w) => ({
    ...w,
    number: numberAt[keyOf(w.row, w.col)] ?? 0,
  }));
  return { words, numberAt };
}

function bestKey(id: PuzzleId): string {
  return `gradeup-teka-teki-silang-best-${id}`;
}

function loadBestTimes(): Record<PuzzleId, number> {
  const best: Record<PuzzleId, number> = {
    hewan: 0,
    matematika: 0,
    bahasa: 0,
    profesi: 0,
    olahraga: 0,
    kendaraan: 0,
    tanaman: 0,
    pakaian: 0,
    sekolah: 0,
    inggris: 0,
    tubuh: 0,
    makanan: 0,
    geografi: 0,
    sains: 0,
  };
  try {
    (Object.keys(best) as PuzzleId[]).forEach((id) => {
      const raw = window.localStorage.getItem(bestKey(id));
      const value = raw === null ? 0 : Number.parseInt(raw, 10);
      best[id] = Number.isFinite(value) && value > 0 ? value : 0;
    });
  } catch {
    // localStorage tidak tersedia — waktu terbaik tetap 0.
  }
  return best;
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function isCellInWord(w: Word, r: number, c: number): boolean {
  if (w.dir === "across") {
    return r === w.row && c >= w.col && c < w.col + w.answer.length;
  }
  return c === w.col && r >= w.row && r < w.row + w.answer.length;
}

function cellIndexInWord(w: Word, r: number, c: number): number {
  return w.dir === "across" ? c - w.col : r - w.row;
}

// Jam terisolasi (pola TimerBadge ujian): tick 1 detik hanya me-render
// lencana waktu ini, bukan grid dan daftar petunjuk di halaman induk.
// Nilai detik tetap dicatat ke secondsRef milik induk agar layar selesai
// dan waktu terbaik memakai angka yang sama seperti sebelumnya.
function ElapsedTimer({ secondsRef }: { secondsRef: { current: number } }) {
  const [seconds, setSeconds] = useState(secondsRef.current);

  useEffect(() => {
    const id = window.setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [secondsRef]);

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-emerald-900/10 bg-white/90 px-4 py-2.5 shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80">
      <Timer size={17} className="text-teal-600 dark:text-teal-400" />
      <span className="text-lg font-black tabular-nums text-slate-900 dark:text-white">
        {formatTime(seconds)}
      </span>
    </div>
  );
}

// Sel grid ter-memo: hanya render ulang bila huruf/statusnya sendiri
// berubah. onSelect stabil (useCallback di induk) agar memo efektif.
const CrosswordCell = memo(function CrosswordCell({
  r,
  c,
  letter,
  isHinted,
  check,
  isSelectedCell,
  inSelectedWord,
  number,
  onSelect,
}: {
  r: number;
  c: number;
  letter: string;
  isHinted: boolean;
  check: boolean | undefined;
  isSelectedCell: boolean;
  inSelectedWord: boolean;
  number: number | undefined;
  onSelect: (r: number, c: number) => void;
}) {
  let cellClass =
    "border-slate-400 bg-white hover:border-emerald-500 dark:border-slate-500 dark:bg-slate-900 dark:hover:border-emerald-400";
  if (inSelectedWord) {
    cellClass =
      "border-emerald-300 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/50";
  }
  if (isSelectedCell) {
    cellClass =
      "border-emerald-500 bg-emerald-100 ring-2 ring-emerald-400 dark:border-emerald-400 dark:bg-emerald-900/60";
  }
  if (isHinted) {
    cellClass =
      "border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-500 dark:bg-amber-950/50 dark:text-amber-200";
  }
  if (check === true) {
    cellClass =
      "border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-500";
  } else if (check === false) {
    cellClass =
      "border-rose-500 bg-rose-100 text-rose-700 dark:border-rose-400 dark:bg-rose-950/50 dark:text-rose-300";
  }
  return (
    <button
      type="button"
      onClick={() => onSelect(r, c)}
      aria-label={`Kotak baris ${r + 1} kolom ${c + 1}${
        number ? `, nomor ${number}` : ""
      }`}
      className={`relative flex aspect-square w-full items-center justify-center rounded-md border-2 text-base font-extrabold uppercase transition-colors sm:text-lg ${cellClass}`}
    >
      {number !== undefined && (
        <span className="absolute left-0.5 top-0 text-[8px] font-bold leading-none text-slate-400 dark:text-slate-500 sm:text-[9px]">
          {number}
        </span>
      )}
      {letter}
    </button>
  );
});

export default function TekaTekiSilangPage() {
  const [phase, setPhase] = useState<Phase>("menu");
  const [puzzleId, setPuzzleId] = useState<PuzzleId>("hewan");
  const [cells, setCells] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [hinted, setHinted] = useState<Record<string, boolean>>({});
  const [selectedWord, setSelectedWord] = useState<Word | null>(null);
  const [selectedCell, setSelectedCell] = useState<{
    r: number;
    c: number;
  } | null>(null);
  const [hintsLeft, setHintsLeft] = useState(MAX_HINTS);
  // Waktu akhir untuk layar selesai; tick berjalan di ElapsedTimer.
  const [finalSeconds, setFinalSeconds] = useState(0);
  const [bestTimes, setBestTimes] =
    useState<Record<PuzzleId, number>>(loadBestTimes);
  const [newBest, setNewBest] = useState(false);
  const [xpAwarded, setXpAwarded] = useState(0);

  const secondsRef = useRef(0);
  // Penjaga agar XP hanya diminta sekali per penyelesaian teka-teki.
  const xpRequestedRef = useRef(false);

  const puzzle =
    PUZZLES.find((p) => p.id === puzzleId) ?? PUZZLES[0];
  const { words, numberAt, solution } = useMemo(() => {
    const sol = buildSolution(puzzle);
    const numbered = buildNumberedWords(puzzle, sol);
    return { words: numbered.words, numberAt: numbered.numberAt, solution: sol };
  }, [puzzle]);

  // Peta sel -> kata yang melewatinya, dihitung sekali per puzzle
  // (sebelumnya wordsAt memfilter seluruh kata setiap dipanggil).
  const wordsByCell = useMemo(() => {
    const map = new Map<string, Word[]>();
    words.forEach((w) => {
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.row + (w.dir === "down" ? i : 0);
        const c = w.col + (w.dir === "across" ? i : 0);
        const key = keyOf(r, c);
        const list = map.get(key);
        if (list) list.push(w);
        else map.set(key, [w]);
      }
    });
    return map;
  }, [words]);

  const wordsAt = (r: number, c: number): Word[] =>
    wordsByCell.get(keyOf(r, c)) ?? [];

  // Kata yang sudah lengkap, dihitung ulang hanya saat isi sel berubah
  // (bukan per tick jam / per render daftar petunjuk).
  const completedWordKeys = useMemo(() => {
    const done = new Set<string>();
    words.forEach((w) => {
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.row + (w.dir === "down" ? i : 0);
        const c = w.col + (w.dir === "across" ? i : 0);
        if (cells[keyOf(r, c)] !== solution[keyOf(r, c)]) return;
      }
      done.add(`${w.dir}-${w.number}`);
    });
    return done;
  }, [words, cells, solution]);

  const completedCount = completedWordKeys.size;
  const allComplete = completedCount === words.length;

  // Sel-sel kata terpilih untuk sorotan grid, sekali per pilihan kata.
  const selectedWordCells = useMemo(() => {
    const keys = new Set<string>();
    if (selectedWord) {
      for (let i = 0; i < selectedWord.answer.length; i++) {
        const r = selectedWord.row + (selectedWord.dir === "down" ? i : 0);
        const c = selectedWord.col + (selectedWord.dir === "across" ? i : 0);
        keys.add(keyOf(r, c));
      }
    }
    return keys;
  }, [selectedWord]);

  // Semua kata selesai -> teka-teki selesai, simpan waktu terbaik.
  useEffect(() => {
    if (phase !== "playing" || !allComplete) return;
    const best = bestTimes[puzzleId] ?? 0;
    const t = secondsRef.current;
    setFinalSeconds(t);
    if (best === 0 || t < best) {
      setNewBest(true);
      const next = { ...bestTimes, [puzzleId]: t };
      setBestTimes(next);
      try {
        window.localStorage.setItem(bestKey(puzzleId), String(t));
      } catch {
        // localStorage tidak tersedia — waktu terbaik sesi ini tetap tampil.
      }
    }
    setPhase("finished");

    // Minta XP penyelesaian ini ke server, sekali saja. Jumlah XP
    // ditentukan server dari tingkat kesulitan tema; kegagalan tidak
    // mengganggu layar selesai.
    if (!xpRequestedRef.current) {
      xpRequestedRef.current = true;
      const difficulty =
        PUZZLES.find((p) => p.id === puzzleId)?.difficulty ?? "";
      void awardGameXp("teka-teki-silang", 0, difficulty).then((xp) => {
        if (xp > 0) setXpAwarded(xp);
      });
    }
  }, [phase, allComplete, bestTimes, puzzleId]);

  function startPuzzle(id: PuzzleId) {
    const target = PUZZLES.find((p) => p.id === id) ?? PUZZLES[0];
    const numbered = buildNumberedWords(target, buildSolution(target));
    const first =
      numbered.words.find((w) => w.dir === "across") ?? numbered.words[0];
    setPuzzleId(id);
    setCells({});
    setChecked({});
    setHinted({});
    setSelectedWord(first ?? null);
    setSelectedCell(
      first ? { r: first.row, c: first.col } : null,
    );
    setHintsLeft(MAX_HINTS);
    secondsRef.current = 0;
    setFinalSeconds(0);
    setNewBest(false);
    setXpAwarded(0);
    xpRequestedRef.current = false;
    setPhase("playing");
  }

  // Handler klik sel versi terbaru disimpan di ref agar selectCell
  // stabil dan memo CrosswordCell tidak batal setiap render induk.
  const selectCellRef = useRef<(r: number, c: number) => void>(() => {});
  function handleSelectCell(r: number, c: number) {
    if (phase !== "playing") return;
    if (solution[keyOf(r, c)] === undefined) return;
    const candidates = wordsAt(r, c);
    if (candidates.length === 0) return;
    const current =
      selectedWord &&
      candidates.find(
        (w) => w.number === selectedWord.number && w.dir === selectedWord.dir,
      );
    let next: Word;
    if (
      current &&
      candidates.length > 1 &&
      selectedCell &&
      selectedCell.r === r &&
      selectedCell.c === c
    ) {
      // Ketuk kotak yang sama lagi -> ganti arah (mendatar/menurun).
      next = candidates.find((w) => w.dir !== current.dir) ?? current;
    } else if (current) {
      next = current;
    } else {
      next =
        candidates.find((w) => w.dir === "across") ?? candidates[0];
    }
    setSelectedWord(next);
    setSelectedCell({ r, c });
  }
  useEffect(() => {
    selectCellRef.current = handleSelectCell;
  });
  const selectCell = useCallback((r: number, c: number) => {
    selectCellRef.current(r, c);
  }, []);

  function selectWord(w: Word) {
    if (phase !== "playing") return;
    setSelectedWord(w);
    setSelectedCell({ r: w.row, c: w.col });
  }

  // Hasil Periksa hanya berlaku untuk isi grid saat tombol ditekan: begitu
  // satu huruf berubah (diketik/dihapus/dibuka lewat Bantuan), seluruh
  // status pemeriksaan dikosongkan supaya teks "X huruf benar" tidak pernah
  // menampilkan angka basi dari pemeriksaan sebelumnya.
  function clearChecks() {
    setChecked({});
  }

  function typeLetter(letter: string) {
    if (phase !== "playing" || !selectedCell || !selectedWord) return;
    const key = keyOf(selectedCell.r, selectedCell.c);
    if (hinted[key]) return;
    setCells((prev) => ({ ...prev, [key]: letter }));
    clearChecks();
    // Maju ke kotak berikutnya di kata yang dipilih.
    const idx = cellIndexInWord(
      selectedWord,
      selectedCell.r,
      selectedCell.c,
    );
    if (idx >= 0 && idx < selectedWord.answer.length - 1) {
      const nr = selectedWord.row + (selectedWord.dir === "down" ? idx + 1 : 0);
      const nc =
        selectedWord.col + (selectedWord.dir === "across" ? idx + 1 : 0);
      setSelectedCell({ r: nr, c: nc });
    }
  }

  function eraseLetter() {
    if (phase !== "playing" || !selectedCell || !selectedWord) return;
    const key = keyOf(selectedCell.r, selectedCell.c);
    if (hinted[key]) return;
    if (cells[key]) {
      setCells((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      clearChecks();
      return;
    }
    // Kotak sudah kosong -> mundur ke kotak sebelumnya lalu hapus.
    const idx = cellIndexInWord(
      selectedWord,
      selectedCell.r,
      selectedCell.c,
    );
    if (idx > 0) {
      const pr = selectedWord.row + (selectedWord.dir === "down" ? idx - 1 : 0);
      const pc =
        selectedWord.col + (selectedWord.dir === "across" ? idx - 1 : 0);
      const pkey = keyOf(pr, pc);
      if (!hinted[pkey]) {
        setCells((prev) => {
          const next = { ...prev };
          delete next[pkey];
          return next;
        });
        clearChecks();
      }
      setSelectedCell({ r: pr, c: pc });
    }
  }

  function checkAnswers() {
    if (phase !== "playing") return;
    const next: Record<string, boolean> = {};
    Object.keys(cells).forEach((key) => {
      next[key] = cells[key] === solution[key];
    });
    setChecked(next);
  }

  function useHint() {
    if (phase !== "playing" || hintsLeft <= 0) return;
    // Cari kotak kosong/salah di kata terpilih dulu, lalu di kata mana pun.
    const ordered = selectedWord
      ? [selectedWord, ...words.filter((w) => w !== selectedWord)]
      : words;
    for (const w of ordered) {
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.row + (w.dir === "down" ? i : 0);
        const c = w.col + (w.dir === "across" ? i : 0);
        const key = keyOf(r, c);
        if (hinted[key]) continue;
        if (cells[key] === solution[key]) continue;
        const letter = solution[key] ?? "";
        setCells((prev) => ({ ...prev, [key]: letter }));
        setHinted((prev) => ({ ...prev, [key]: true }));
        clearChecks();
        setHintsLeft((prev) => prev - 1);
        return;
      }
    }
  }

  // Keyboard fisik: huruf A–Z dan Backspace.
  useEffect(() => {
    if (phase !== "playing") return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (/^[a-zA-Z]$/.test(e.key)) {
        typeLetter(e.key.toUpperCase());
      } else if (e.key === "Backspace") {
        e.preventDefault();
        eraseLetter();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, selectedCell, selectedWord, cells, hinted]);

  const acrossWords = useMemo(
    () =>
      words
        .filter((w) => w.dir === "across")
        .sort((a, b) => a.number - b.number),
    [words],
  );
  const downWords = useMemo(
    () =>
      words
        .filter((w) => w.dir === "down")
        .sort((a, b) => a.number - b.number),
    [words],
  );
  const checkedEntries = Object.entries(checked);
  const checkedCorrect = checkedEntries.filter(([, v]) => v).length;
  const checkedWrong = checkedEntries.length - checkedCorrect;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-0 py-4 sm:p-4 md:p-6">
      {/* Kembali ke hub */}
      <Link
        to="/dashboard/games"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400"
      >
        <ArrowLeft size={17} /> Kembali ke Games
      </Link>

      {/* ============ LAYAR MULAI ============ */}
      {phase === "menu" && (
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-3xl border border-emerald-300/20 bg-gradient-to-br from-[#0b2418] via-[#0f3d29] to-[#14533a] p-6 text-white shadow-[0_30px_80px_-40px_rgba(6,78,59,0.7)] md:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(52,211,153,0.22),transparent_55%)]"
            />
            <div className="relative">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 text-amber-300">
                  <Grid3x3 size={26} />
                </span>
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
                    Teka-Teki Silang
                  </h1>
                  <p className="text-sm text-emerald-100/80">
                    Isi kotak-kotak dari petunjuknya!
                  </p>
                </div>
              </div>
              <p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/85">
                Pilih satu tema, baca petunjuknya, lalu ketik huruf demi huruf
                sampai semua kata terisi. Ada tombol Periksa untuk memeriksa
                hurufmu dan Bantuan untuk membuka satu huruf yang benar.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {PUZZLES.map((item) => {
              const best = bestTimes[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="flex flex-col rounded-3xl border border-emerald-900/10 bg-white/90 p-5 shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80"
                >
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <Grid3x3 size={13} />
                    {item.difficulty}
                  </span>
                  <h2 className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1 flex-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    {item.description}
                  </p>
                  <p className="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {item.words.length} kata •{" "}
                    {best > 0
                      ? `Terbaik: ${formatTime(best)}`
                      : "Belum pernah selesai"}
                  </p>
                  <button
                    type="button"
                    onClick={() => startPuzzle(item.id)}
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-md shadow-teal-700/20 transition-all hover:bg-teal-800 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <Play size={16} fill="currentColor" />
                    Mulai
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============ LAYAR BERMAIN ============ */}
      {phase === "playing" && (
        <div className="space-y-5">
          {/* Info teka-teki */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900 dark:text-white">
                <Grid3x3 size={22} className="text-emerald-600 dark:text-emerald-400" />
                Teka-Teki Silang — {puzzle.title}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {completedCount} dari {words.length} kata selesai
                {selectedWord && (
                  <>
                    {" • "}
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {selectedWord.number}{" "}
                      {selectedWord.dir === "across" ? "Mendatar" : "Menurun"}
                    </span>
                  </>
                )}
              </p>
            </div>
            <ElapsedTimer secondsRef={secondsRef} />
          </div>

          {/* Progres */}
          <div
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={words.length}
            className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${(completedCount / words.length) * 100}%` }}
            />
          </div>

          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
            <div className="space-y-5">
              {/* Grid */}
              <div className="rounded-3xl border border-emerald-900/10 bg-white/90 p-2 shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80 sm:p-4 md:p-5">
                <div className="overflow-x-auto pb-1">
                  <div
                    className="mx-auto grid w-full max-w-[540px] gap-[3px]"
                    style={{
                      gridTemplateColumns: `repeat(${puzzle.cols}, minmax(0, 1fr))`,
                    }}
                    role="grid"
                    aria-label="Grid teka-teki silang"
                  >
                    {Array.from({ length: puzzle.rows }, (_, r) =>
                      Array.from({ length: puzzle.cols }, (_, c) => {
                        const key = keyOf(r, c);
                        const solutionLetter = solution[key];
                        if (solutionLetter === undefined) {
                          return <div key={key} aria-hidden="true" />;
                        }
                        return (
                          <CrosswordCell
                            key={key}
                            r={r}
                            c={c}
                            letter={cells[key] ?? ""}
                            isHinted={hinted[key] === true}
                            check={checked[key]}
                            isSelectedCell={
                              selectedCell?.r === r && selectedCell?.c === c
                            }
                            inSelectedWord={selectedWordCells.has(key)}
                            number={numberAt[key]}
                            onSelect={selectCell}
                          />
                        );
                      }),
                    )}
                  </div>
                </div>

                {/* Petunjuk kata terpilih */}
                {selectedWord && (
                  <p className="mt-4 rounded-2xl bg-emerald-50/80 px-4 py-3 text-sm leading-6 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
                    <span className="font-extrabold">
                      {selectedWord.number}{" "}
                      {selectedWord.dir === "across" ? "Mendatar" : "Menurun"}:
                    </span>{" "}
                    {selectedWord.clue}
                  </p>
                )}

                {/* Tombol aksi */}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={checkAnswers}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-teal-700/20 transition-all hover:bg-teal-800 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <CheckCircle2 size={16} />
                    Periksa
                  </button>
                  <button
                    type="button"
                    onClick={useHint}
                    disabled={hintsLeft <= 0}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-50 px-5 py-2.5 text-sm font-bold text-amber-700 transition-all hover:bg-amber-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/60"
                  >
                    <Lightbulb size={16} />
                    Bantuan ({hintsLeft} tersisa)
                  </button>
                </div>

                {checkedEntries.length > 0 && (
                  <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-400">
                    Pemeriksaan: {checkedCorrect} huruf benar • {checkedWrong}{" "}
                    huruf salah
                  </p>
                )}
              </div>

              {/* Keyboard layar */}
              <div className="space-y-1.5" aria-label="Keyboard huruf">
                {KEYBOARD_ROWS.map((row) => (
                  <div key={row} className="flex gap-1.5">
                    {row.split("").map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => typeLetter(letter)}
                        className="h-11 flex-1 rounded-lg border border-slate-200 bg-white text-sm font-extrabold text-slate-800 shadow-sm transition-all hover:border-emerald-400 hover:bg-emerald-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40"
                      >
                        {letter}
                      </button>
                    ))}
                    {row === "ZXCVBNM" && (
                      <button
                        type="button"
                        onClick={eraseLetter}
                        aria-label="Hapus huruf"
                        className="flex h-11 flex-[1.6] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white text-sm font-extrabold text-slate-800 shadow-sm transition-all hover:border-rose-400 hover:bg-rose-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-rose-500 dark:hover:bg-rose-950/40"
                      >
                        <Eraser size={16} />
                        Hapus
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Daftar petunjuk */}
            <div className="mt-5 space-y-4 lg:mt-0">
              {(
                [
                  { title: "Mendatar", list: acrossWords },
                  { title: "Menurun", list: downWords },
                ] as const
              ).map(({ title, list }) => (
                <div
                  key={title}
                  className="rounded-3xl border border-emerald-900/10 bg-white/90 p-5 shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80"
                >
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {title}
                  </h2>
                  <ul className="mt-3 space-y-1">
                    {list.map((w) => {
                      const complete = completedWordKeys.has(
                        `${w.dir}-${w.number}`,
                      );
                      const active =
                        selectedWord?.number === w.number &&
                        selectedWord?.dir === w.dir;
                      return (
                        <li key={`${w.dir}-${w.number}`}>
                          <button
                            type="button"
                            onClick={() => selectWord(w)}
                            className={`flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-sm leading-6 transition-colors ${
                              active
                                ? "bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100"
                                : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                            }`}
                          >
                            <span className="shrink-0 font-extrabold">
                              {w.number}.
                            </span>
                            <span className="flex-1">{w.clue}</span>
                            {complete && (
                              <CheckCircle2
                                size={17}
                                className="mt-1 shrink-0 text-emerald-500"
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============ LAYAR SELESAI ============ */}
      {phase === "finished" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-emerald-900/10 bg-white/90 p-6 text-center shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80 md:p-8">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-500 ring-1 ring-inset ring-amber-500/20 dark:bg-amber-950/40">
              <Trophy size={32} />
            </span>
            <h2 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
              Teka-Teki Selesai!
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Kamu menyelesaikan teka-teki {puzzle.title} — hebat!
            </p>
            {newBest && (
              <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:bg-amber-950/40 dark:text-amber-300">
                <Trophy size={13} /> Waktu terbaik baru!
              </p>
            )}
            <p className="mt-4 text-5xl font-black tabular-nums text-teal-700 dark:text-emerald-400">
              {formatTime(finalSeconds)}
            </p>
            <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">
              Waktu penyelesaian
            </p>
            {xpAwarded > 0 && (
              <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Trophy size={13} /> +{xpAwarded} XP masuk ke profilmu
              </p>
            )}

            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-emerald-50/80 p-3 dark:bg-emerald-950/40">
                <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {words.length}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Kata selesai
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50/80 p-3 dark:bg-amber-950/30">
                <p className="text-2xl font-black text-amber-600 dark:text-amber-300">
                  {MAX_HINTS - hintsLeft}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Bantuan dipakai
                </p>
              </div>
              <div className="rounded-2xl bg-teal-50/80 p-3 dark:bg-teal-950/40">
                <p className="text-2xl font-black tabular-nums text-teal-700 dark:text-teal-300">
                  {formatTime(bestTimes[puzzleId] ?? 0)}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Waktu terbaik
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => startPuzzle(puzzleId)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white shadow-md shadow-teal-700/20 transition-all hover:bg-teal-800 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <RotateCcw size={16} />
                Main Lagi
              </button>
              <button
                type="button"
                onClick={() => setPhase("menu")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Grid3x3 size={16} />
                Pilih Teka-Teki Lain
              </button>
              <Link
                to="/dashboard/games"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ArrowLeft size={16} />
                Kembali ke Games
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
