import { hasRawSymbol } from "./symbol-warning";
import {
  normalizeTrueFalseKey,
  validateComplexQuestion,
  type ComplexQuestionType,
  type ComplexStatement,
} from "../../utils/complex-questions";

/**
 * Validasi pilihan jawaban soal untuk form admin.
 *
 * Dipakai bersama oleh form bank soal, form soal paket ujian, dan
 * form soal checkpoint materi agar aturannya konsisten (pola yang
 * sama dengan SymbolWarning di symbol-warning.tsx, bedanya hasil
 * validasi ini MEMBLOKIR simpan, bukan sekadar peringatan).
 *
 * Aturan:
 * 1. Kunci jawaban wajib menunjuk pilihan yang terisi.
 * 2. Minimal 3 pilihan jawaban terisi (satu pilihan boleh kosong).
 * 3. Tidak ada pilihan yang duplikat persis. Perbandingan mengabaikan
 *    beda spasi di tepi dan beda huruf kapital/kecil, jadi
 *    " Jakarta " dan "jakarta" dianggap sama. Beda spasi di tengah
 *    teks tidak diabaikan.
 */

export interface ValidatableOption {
  id: string;
  text: string;
}

export interface QuestionOptionsValidation {
  /** Masalah pada pilihan jawaban (kurang dari 3 terisi / duplikat). */
  optionsError?: string;
  /** Masalah pada kunci jawaban (menunjuk pilihan kosong / tidak ada). */
  correctAnswerError?: string;
}

/** Pilihan yang terisi (teksnya tidak kosong setelah spasi tepi dibuang). */
export const filledOptions = <T extends ValidatableOption>(
  options: T[]
): T[] => options.filter((option) => option.text.trim());

const normalizeForDuplicateCheck = (text: string): string =>
  text.trim().toLowerCase();

export function validateQuestionOptions(
  options: ValidatableOption[],
  correctAnswer: string
): QuestionOptionsValidation {
  const filled = filledOptions(options);
  const optionsMessages: string[] = [];

  if (filled.length < 3) {
    optionsMessages.push(
      `Minimal 3 pilihan jawaban harus diisi (saat ini ${filled.length} pilihan yang terisi).`
    );
  }

  for (let i = 0; i < filled.length; i += 1) {
    for (let j = i + 1; j < filled.length; j += 1) {
      if (
        normalizeForDuplicateCheck(filled[i].text) ===
        normalizeForDuplicateCheck(filled[j].text)
      ) {
        optionsMessages.push(
          `Pilihan ${filled[i].id} dan ${filled[j].id} sama persis ("${filled[i].text.trim()}"). Ubah salah satunya agar tidak duplikat.`
        );
      }
    }
  }

  let correctAnswerError: string | undefined;

  if (!filled.some((option) => option.id === correctAnswer)) {
    const keyOption = options.find(
      (option) => option.id === correctAnswer
    );

    correctAnswerError = keyOption
      ? `Kunci jawaban ${correctAnswer} masih kosong. Isi pilihan ${correctAnswer} atau pilih kunci dari pilihan yang sudah terisi.`
      : "Kunci jawaban belum menunjuk pilihan yang terisi. Pilih salah satu pilihan yang sudah diisi sebagai kunci jawaban.";
  }

  return {
    optionsError:
      optionsMessages.length > 0
        ? optionsMessages.join(" ")
        : undefined,
    correctAnswerError,
  };
}

export interface ImportedQuestionRowInput {
  questionText: string;
  options: ValidatableOption[];
  correctAnswer: string;
  explanation?: string | null;
}

export interface ImportedQuestionRowValidation {
  /** Alasan baris ditolak; setiap pesan diawali nomor baris Excel. */
  errors: string[];
  /**
   * Peringatan simbol mentah. Sama seperti form, peringatan ini
   * tidak memblokir: pemanggil hanya menampilkannya untuk baris
   * yang lolos dan tetap mengimpor baris tersebut.
   */
  warnings: string[];
}

/**
 * Validasi satu baris soal hasil impor Excel dengan aturan yang
 * sama persis dengan form admin: validateQuestionOptions (kunci
 * tidak menunjuk pilihan kosong, minimal 3 pilihan terisi, tidak
 * ada pilihan duplikat persis) ditambah peringatan simbol mentah
 * (^, $...$, &lt;) yang tidak memblokir.
 */
export function validateImportedQuestionRow(
  rowNumber: number,
  { questionText, options, correctAnswer, explanation }: ImportedQuestionRowInput
): ImportedQuestionRowValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const prefix = `Baris ${rowNumber}: `;

  if (!questionText.trim()) {
    errors.push(`${prefix}Pertanyaan masih kosong.`);
  }

  const { optionsError, correctAnswerError } = validateQuestionOptions(
    options,
    correctAnswer
  );

  if (optionsError) {
    errors.push(`${prefix}${optionsError}`);
  }

  if (!options.some((option) => option.id === correctAnswer)) {
    errors.push(
      correctAnswer
        ? `${prefix}Kunci jawaban harus A, B, C, atau D (saat ini "${correctAnswer}").`
        : `${prefix}Kunci jawaban masih kosong. Isi A, B, C, atau D.`
    );
  } else if (correctAnswerError) {
    errors.push(`${prefix}${correctAnswerError}`);
  }

  const symbolFields: string[] = [];

  if (hasRawSymbol(questionText)) symbolFields.push("pertanyaan");

  options.forEach((option) => {
    if (hasRawSymbol(option.text)) {
      symbolFields.push(`pilihan ${option.id}`);
    }
  });

  if (hasRawSymbol(explanation)) symbolFields.push("pembahasan");

  if (symbolFields.length > 0) {
    warnings.push(
      `${prefix}Simbol mentah pada ${symbolFields.join(", ")} ` +
        "(^, $...$, atau &lt;) akan tampil apa adanya ke siswa, " +
        "pakai simbol asli seperti ² × ÷ √. " +
        "Peringatan ini tidak memblokir impor baris tersebut."
    );
  }

  return { errors, warnings };
}


export interface ImportedComplexQuestionRowInput {
  questionText: string;
  options: ValidatableOption[];
  statements: ComplexStatement[];
  statementKeys: (string | null | undefined)[];
  correctOptionIds: string[];
  explanation?: string | null;
  questionType: ComplexQuestionType;
}

/**
 * Validasi satu baris soal kompleks hasil impor Excel dengan aturan
 * yang sama seperti form admin (validateComplexQuestion) ditambah
 * peringatan simbol mentah yang tidak memblokir.
 */
export function validateImportedComplexQuestionRow(
  rowNumber: number,
  {
    questionText,
    options,
    statements,
    statementKeys,
    correctOptionIds,
    explanation,
    questionType,
  }: ImportedComplexQuestionRowInput
): ImportedQuestionRowValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const prefix = `Baris ${rowNumber}: `;

  if (!questionText.trim()) {
    errors.push(`${prefix}Pertanyaan masih kosong.`);
  }

  const complexErrors = validateComplexQuestion({
    question_type: questionType,
    question_text: questionText,
    options,
    correct_answer: "",
    statements,
    statement_keys: statementKeys,
    correct_option_ids: correctOptionIds,
  });

  complexErrors.forEach((message) => errors.push(`${prefix}${message}`));

  // Kunci pernyataan yang tidak bisa dibaca (mis. diisi "Ya") harus
  // ditolak dengan pesan yang menyebut kolomnya.
  if (questionType === "kompleks_benar_salah") {
    statementKeys.forEach((key, index) => {
      if (key !== null && key !== undefined && String(key).trim() !== "" && normalizeTrueFalseKey(key) === null) {
        errors.push(
          `${prefix}Kunci pernyataan ${index + 1} harus Benar atau Salah (saat ini "${key}").`
        );
      }
    });
  }

  const symbolFields: string[] = [];

  if (hasRawSymbol(questionText)) symbolFields.push("pertanyaan");

  options.forEach((option) => {
    if (hasRawSymbol(option.text)) {
      symbolFields.push(`pilihan ${option.id}`);
    }
  });

  statements.forEach((statement, index) => {
    if (hasRawSymbol(statement.text)) {
      symbolFields.push(`pernyataan ${index + 1}`);
    }
  });

  if (hasRawSymbol(explanation)) symbolFields.push("pembahasan");

  if (symbolFields.length > 0) {
    warnings.push(
      `${prefix}Simbol mentah pada ${symbolFields.join(", ")} ` +
        "(^, $...$, atau &lt;) akan tampil apa adanya ke siswa, " +
        "pakai simbol asli seperti ² × ÷ √. " +
        "Peringatan ini tidak memblokir impor baris tersebut."
    );
  }

  return { errors, warnings };
}
