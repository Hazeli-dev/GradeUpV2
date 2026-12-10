
import * as XLSX from "xlsx";

import {
  filledOptions,
  validateImportedQuestionRow,
} from "../components/admin/question-validation";

export interface ExcelQuestionRow {
  category?: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation?: string;
}

export type ParsedExamQuestion = {
  exam_package_id: string;
  category: string;
  question_text: string;
  options: { id: string; text: string }[];
  correct_answer: string;
  explanation: string | null;
  image_url: string | null;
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
}

// Validasi bersama semua baris dengan aturan form admin
// (validateImportedQuestionRow). Pilihan kosong tidak ikut
// disimpan, sama seperti simpan dari form.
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

    // Baris yang seluruhnya kosong dilewati, bukan dianggap cacat.
    if (
      !questionText &&
      options.every((option) => !option.text) &&
      !correctAnswer &&
      !explanation
    ) {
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
      image_url: null,
      image_enabled: false,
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
  }));
};
