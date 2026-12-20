
import * as XLSX from "xlsx";

import {
  filledOptions,
  validateImportedComplexQuestionRow,
  validateImportedQuestionRow,
} from "../components/admin/question-validation";
import {
  canonicalCorrectAnswer,
  normalizeQuestionType,
  normalizeTrueFalseKey,
  type ComplexQuestionType,
  type ComplexStatement,
} from "./complex-questions";
import {
  questionImageForSave,
  validateQuestionImageUrl,
} from "./question-image";

export interface ExcelQuestionRow {
  category?: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation?: string;
  /** Link gambar pendukung soal (https://...), boleh kosong. */
  image_url?: string;
  /** Teks alternatif gambar, boleh kosong. */
  image_alt?: string;
  /** Kolom baru soal kompleks (kosong = Pilihan Ganda, file lama tetap lolos). */
  question_type?: string;
  level?: string | number;
  indicator?: string;
  pernyataan_1?: string;
  pernyataan_2?: string;
  pernyataan_3?: string;
  kunci_pernyataan_1?: string;
  kunci_pernyataan_2?: string;
  kunci_pernyataan_3?: string;
  kunci_jawaban_ganda?: string;
}

export type ParsedExamQuestion = {
  exam_package_id: string;
  category: string;
  question_text: string;
  options: { id: string; text: string }[];
  correct_answer: string;
  explanation: string | null;
  image_url: string | null;
  image_alt: string | null;
  question_type: ComplexQuestionType;
  level: number | null;
  indicator: string | null;
  statements: ComplexStatement[];
  correct_answers: string[] | null;
};

export type ExamQuestionPreview = Omit<
  ParsedExamQuestion,
  "exam_package_id"
> & {
  image_enabled: boolean;
};

const normalize = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value).trim();

const readExcelRows = (file: File): Promise<ExcelQuestionRow[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      try {
        const result = event.target?.result;

        if (!result) {
          throw new Error("File Excel kosong atau tidak dapat dibaca.");
        }

        const workbook = XLSX.read(new Uint8Array(result as ArrayBuffer), {
          type: "array",
        });

        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];

        if (!firstSheet) {
          throw new Error("Sheet Excel tidak ditemukan.");
        }

        const rows = XLSX.utils.sheet_to_json<ExcelQuestionRow>(firstSheet, {
          defval: "",
        });

        if (rows.length === 0) {
          throw new Error("File Excel belum berisi soal.");
        }

        resolve(rows);
      } catch (error) {
        reject(
          error instanceof Error
            ? error
            : new Error("Format file Excel tidak valid.")
        );
      }
    };

    reader.onerror = () => reject(new Error("Gagal membaca file Excel."));
    reader.readAsArrayBuffer(file);
  });
};

// Download template Excel.
export const downloadQuestionTemplate = () => {
  const templateData = [
    {
      category: "Matematika",
      question_text: "Berapakah hasil dari 15 + 25?",
      option_a: "30",
      option_b: "35",
      option_c: "40",
      option_d: "45",
      correct_answer: "C",
      explanation: "15 + 25 = 40.",
      image_url: "",
      image_alt: "",
    },
    {
      category: "Bahasa Indonesia",
      question_text: "Gagasan utama dalam sebuah paragraf disebut...",
      option_a: "Ide pokok",
      option_b: "Kalimat penjelas",
      option_c: "Kesimpulan",
      option_d: "Judul",
      correct_answer: "A",
      explanation: "Ide pokok merupakan inti paragraf.",
    },
    {
      category: "Matematika",
      question_text: "Perhatikan pernyataan berikut. Tentukan Benar atau Salah untuk setiap pernyataan.",
      option_a: "",
      option_b: "",
      option_c: "",
      option_d: "",
      correct_answer: "B,B,S",
      explanation: "2/3 = 4/6 (Benar), 5/6 = 10/12 (Benar), 3/5 = 6/10 bukan 6/12 (Salah).",
      question_type: "kompleks_benar_salah",
      level: 2,
      indicator: "Menilai kesenilaian dua pecahan",
      pernyataan_1: "2/3 senilai dengan 4/6.",
      pernyataan_2: "5/6 senilai dengan 10/12.",
      pernyataan_3: "3/5 senilai dengan 6/12.",
      kunci_pernyataan_1: "Benar",
      kunci_pernyataan_2: "Benar",
      kunci_pernyataan_3: "Salah",
    },
    {
      category: "Matematika",
      question_text: "Pilih semua pecahan yang senilai dengan 3/4.",
      option_a: "6/8",
      option_b: "9/12",
      option_c: "12/16",
      option_d: "6/12",
      correct_answer: "A,B,C",
      explanation: "6/8, 9/12, dan 12/16 semuanya = 3/4. Sementara 6/12 = 1/2.",
      question_type: "kompleks_jawaban_ganda",
      level: 2,
      indicator: "Menentukan semua pecahan yang senilai dengan pecahan tertentu",
      kunci_jawaban_ganda: "A,B,C",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(templateData);
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Template Soal");

  XLSX.writeFile(workbook, "Template_Import_Soal_GradeUp.xlsx");
};

export interface ParsedBankQuestion {
  category: string;
  question_text: string;
  options: { id: string; text: string }[];
  correct_answer: string;
  explanation: string | null;
  image_url: string | null;
  image_alt: string | null;
  question_type: ComplexQuestionType;
  level: number | null;
  indicator: string | null;
  statements: ComplexStatement[];
  correct_answers: string[] | null;
}

/**
 * Hasil impor Excel soal. Baris cacat ditolak satu per satu dan
 * dilaporkan di `errors` (per baris, Bahasa Indonesia), baris yang
 * baik tetap masuk di `questions`; satu baris cacat tidak lagi
 * menggagalkan seluruh berkas. `warnings` berisi peringatan simbol
 * mentah untuk baris yang lolos dan tidak memblokir, sama seperti
 * peringatan simbol di form.
 */
export interface ExcelQuestionImportResult<T> {
  questions: T[];
  errors: string[];
  warnings: string[];
}

interface ParsedQuestionRow {
  category: string;
  question_text: string;
  options: { id: string; text: string }[];
  correct_answer: string;
  explanation: string | null;
  image_url: string | null;
  image_alt: string | null;
  question_type: ComplexQuestionType;
  level: number | null;
  indicator: string | null;
  statements: ComplexStatement[];
  correct_answers: string[] | null;
}

// Validasi bersama semua baris dengan aturan form admin
// (validateImportedQuestionRow untuk Pilihan Ganda,
// validateImportedComplexQuestionRow untuk soal kompleks).
// Pilihan kosong tidak ikut disimpan, sama seperti simpan dari form.
// Kolom baru soal kompleks boleh kosong: baris tanpa question_type
// tetap dibaca sebagai Pilihan Ganda (file Excel lama tetap lolos).
const parseLevel = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5
    ? parsed
    : null;
};

const parseMultiKeys = (value: unknown): string[] => {
  const text = normalize(value);
  if (!text) return [];
  return [...new Set(
    text
      .split(/[,;\s]+/)
      .map((part) => part.trim().toUpperCase())
      .filter(Boolean)
  )].sort();
};

const parseQuestionRows = (
  rows: ExcelQuestionRow[],
  category?: string
): ExcelQuestionImportResult<ParsedQuestionRow> => {
  const questions: ParsedQuestionRow[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  rows.forEach((row, index) => {
    const questionText = normalize(row.question_text);

    const options = [
      { id: "A", text: normalize(row.option_a) },
      { id: "B", text: normalize(row.option_b) },
      { id: "C", text: normalize(row.option_c) },
      { id: "D", text: normalize(row.option_d) },
    ];

    const correctAnswer = normalize(row.correct_answer).toUpperCase();
    const explanation = normalize(row.explanation) || null;
    const image = questionImageForSave(row.image_url, row.image_alt);
    const imageError = validateQuestionImageUrl(row.image_url);
    const questionType = normalizeQuestionType(row.question_type);
    const level = parseLevel(row.level);
    const indicator = normalize(row.indicator) || null;

    // Baris yang seluruhnya kosong dilewati, bukan dianggap cacat.
    if (
      !questionText &&
      options.every((option) => !option.text) &&
      !correctAnswer &&
      !explanation &&
      !normalize(row.pernyataan_1) &&
      !normalize(row.pernyataan_2) &&
      !normalize(row.pernyataan_3) &&
      !normalize(row.kunci_jawaban_ganda) &&
      !image.image_url
    ) {
      return;
    }

    if (imageError) {
      errors.push(`Baris ${index + 2}: ${imageError}`);
      return;
    }

    if (questionType !== "pilihan_ganda") {
      const statements: ComplexStatement[] = [
        { id: "1", text: normalize(row.pernyataan_1) },
        { id: "2", text: normalize(row.pernyataan_2) },
        { id: "3", text: normalize(row.pernyataan_3) },
      ];
      const statementKeys = [
        normalizeTrueFalseKey(row.kunci_pernyataan_1),
        normalizeTrueFalseKey(row.kunci_pernyataan_2),
        normalizeTrueFalseKey(row.kunci_pernyataan_3),
      ];
      const correctOptionIds = parseMultiKeys(row.kunci_jawaban_ganda);

      const validation = validateImportedComplexQuestionRow(index + 2, {
        questionText,
        options,
        statements,
        statementKeys,
        correctOptionIds,
        explanation,
        questionType,
      });

      if (validation.errors.length > 0) {
        errors.push(...validation.errors);
        return;
      }

      warnings.push(...validation.warnings);

      const correctAnswers =
        questionType === "kompleks_benar_salah"
          ? (statementKeys as string[])
          : correctOptionIds;

      questions.push({
        category: category || normalize(row.category) || "Umum",
        question_text: questionText,
        options:
          questionType === "kompleks_benar_salah"
            ? []
            : filledOptions(options),
        correct_answer: canonicalCorrectAnswer({
          question_type: questionType,
          correct_answer: correctAnswer,
          statement_keys: statementKeys,
          correct_option_ids: correctOptionIds,
        }),
        explanation,
        ...image,
        question_type: questionType,
        level,
        indicator,
        statements:
          questionType === "kompleks_benar_salah" ? statements : [],
        correct_answers: correctAnswers,
      });
      return;
    }

    const validation = validateImportedQuestionRow(index + 2, {
      questionText,
      options,
      correctAnswer,
      explanation,
    });

    if (validation.errors.length > 0) {
      errors.push(...validation.errors);
      return;
    }

    warnings.push(...validation.warnings);

    questions.push({
      category: category || normalize(row.category) || "Umum",
      question_text: questionText,
      options: filledOptions(options),
      correct_answer: correctAnswer,
      explanation,
      ...image,
      question_type: "pilihan_ganda",
      level,
      indicator,
      statements: [],
      correct_answers: null,
    });
  });

  if (questions.length === 0 && errors.length === 0) {
    errors.push("File Excel belum berisi soal yang dapat diimpor.");
  }

  return { questions, errors, warnings };
};

// Parser bank soal.
export const parseQuestionsExcel = async (
  file: File
): Promise<ExcelQuestionImportResult<ParsedBankQuestion>> => {
  const rows = await readExcelRows(file);

  return parseQuestionRows(rows);
};

// Parser untuk preview sebelum soal disimpan ke database.
export const parseQuestionsExcelPreview = async (
  file: File,
  category: string
): Promise<ExcelQuestionImportResult<ExamQuestionPreview>> => {
  const rows = await readExcelRows(file);
  const result = parseQuestionRows(rows, category);

  return {
    ...result,
    questions: result.questions.map((question) => ({
      ...question,
      image_enabled: Boolean(question.image_url),
    })),
  };
};

// Parser khusus paket ujian.
// Tetap tersedia untuk kompatibilitas dengan pemanggil lama;
// hanya mengembalikan baris yang lolos validasi.
export const parseQuestionsExcelForExam = async (
  file: File,
  examPackageId: string,
  category: string
): Promise<ParsedExamQuestion[]> => {
  if (!examPackageId) {
    throw new Error("ID paket ujian tidak ditemukan.");
  }

  const { questions } = await parseQuestionsExcelPreview(file, category);

  return questions.map((question) => ({
    exam_package_id: examPackageId,
    category: question.category,
    question_text: question.question_text,
    options: question.options,
    correct_answer: question.correct_answer,
    explanation: question.explanation,
    image_url: question.image_url,
    image_alt: question.image_alt,
    question_type: question.question_type,
    level: question.level,
    indicator: question.indicator,
    statements: question.statements,
    correct_answers: question.correct_answers,
  }));
};

