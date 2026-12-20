/**
 * Mesin soal kompleks GradeUp — jenis soal baru untuk latihan TKA.
 *
 * Tiga jenis soal sesuai kerangka asesmen TKA:
 *  1. `pilihan_ganda` — Pilihan Ganda Sederhana, 4 opsi A–D, satu kunci
 *     (jenis lama GradeUp, tidak berubah).
 *  2. `kompleks_benar_salah` — Pilihan Ganda Kompleks Kategori: 3
 *     pernyataan, masing-masing dinilai Benar/Salah.
 *  3. `kompleks_jawaban_ganda` — Pilihan Ganda Kompleks Jawaban Ganda:
 *     checkbox, pilih semua jawaban yang benar.
 *
 * ATURAN PENILAIAN (keputusan desain, lihat docs/tka-soal-kompleks.md):
 *  - Di MESIN UJIAN (server, RPC `submit_exam_session_secure`) dan di
 *    kuis latihan, satu soal dihitung BENAR hanya bila SELURUH
 *    jawabannya benar (all-or-nothing): 3/3 pernyataan benar, atau
 *    himpunan pilihan persis sama dengan kunci. Ini menjaga rumus
 *    skor lama tetap berlaku: skor = benar/total × 100, satu soal =
 *    satu poin, `correct_count` tetap bilangan bulat.
 *  - Skor PARSIAL per pernyataan HANYA ditampilkan sebagai informasi
 *    di kuis latihan (mis. "2 dari 3 pernyataan benar"), tidak
 *    mengubah skor soal. Bila GradeUp kelak ingin parsial di ujian,
 *    yang diubah hanya pemakaian `earned` di RPC — penilai di sini
 *    sudah mengembalikan `earned` pecahan untuk Benar/Salah.
 *
 * File ini murni fungsi (tanpa React, tanpa Supabase) supaya bisa
 * dipakai bersama oleh: kuis latihan siswa, halaman attempt ujian,
 * validasi form admin, dan parser impor Excel.
 */

import type { ComplexStatement, QuestionType } from "@/types";

export type { ComplexStatement, QuestionType };

/** Alias yang dipakai form admin & parser Excel. */
export type ComplexQuestionType = QuestionType;

/** Nilai Benar/Salah per pernyataan (disimpan apa adanya di DB). */
export type TrueFalseValue = "Benar" | "Salah";

export const TRUE_FALSE_VALUES: TrueFalseValue[] = ["Benar", "Salah"];

/** Opsi jawaban A–D (dipakai Pilihan Ganda & Jawaban Ganda). */
export interface ComplexOption {
  id: string;
  text: string;
}

/**
 * Bentuk soal yang dipakai mesin kompleks di klien. `options` kosong
 * untuk Benar/Salah (pernyataan tinggal di `statements`); `correct_answer`
 * adalah kunci kanonis turunan (lihat `canonicalCorrectAnswer`) agar
 * ekspor Excel / tampilan lama tetap punya satu kolom kunci.
 */
export interface TkaQuestion {
  id: string;
  category: string;
  grade?: number | null;
  question_text: string;
  image_url?: string | null;
  /** Teks alternatif gambar pendukung (null = alt bawaan). */
  image_alt?: string | null;
  question_type: QuestionType;
  /** Level TKA 1–5 (null = belum diisi, soal lama). */
  level?: number | null;
  /** Indikator kompetensi, mis. "Menentukan pecahan senilai". */
  indicator?: string | null;
  options: ComplexOption[];
  /** Kunci kanonis: PG "A"; Benar/Salah "B,S,B"; Jawaban Ganda "A,C". */
  correct_answer: string;
  /**
   * Kunci terstruktur. Benar/Salah: ["Benar","Salah","Benar"] sejajar
   * `statements`. Jawaban Ganda: ["A","C"] (himpunan, urutan bebas).
   * null untuk Pilihan Ganda.
   */
  correct_answers?: string[] | null;
  /** Hanya Benar/Salah: tepat 3 pernyataan. */
  statements?: ComplexStatement[];
  explanation?: string | null;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  pilihan_ganda: "Pilihan Ganda",
  kompleks_benar_salah: "Kompleks Benar/Salah",
  kompleks_jawaban_ganda: "Kompleks Jawaban Ganda",
};

export const QUESTION_TYPE_SHORT_LABELS: Record<QuestionType, string> = {
  pilihan_ganda: "PG",
  kompleks_benar_salah: "B/S",
  kompleks_jawaban_ganda: "Jawaban Ganda",
};

/** Level TKA yang sah. */
export const TKA_LEVELS = [1, 2, 3, 4, 5] as const;

export function normalizeQuestionType(
  value: unknown
): QuestionType {
  if (
    value === "kompleks_benar_salah" ||
    value === "kompleks_jawaban_ganda"
  ) {
    return value;
  }
  return "pilihan_ganda";
}

export function isComplexQuestion(
  question: Pick<TkaQuestion, "question_type">
): boolean {
  return question.question_type !== "pilihan_ganda";
}

export function questionTypeLabel(type: QuestionType): string {
  return QUESTION_TYPE_LABELS[type] ?? QUESTION_TYPE_LABELS.pilihan_ganda;
}

/** "Level 3" atau "Level belum diisi" bila null. */
export function levelLabel(level: number | null | undefined): string {
  return typeof level === "number" ? `Level ${level}` : "Level —";
}

/**
 * Kunci kanonis satu string (kolom `correct_answer` lama).
 * Dipakai ekspor Excel dan tampilan kunci di admin.
 */
export function canonicalCorrectAnswer(input: {
  question_type: QuestionType;
  correct_answer?: string;
  statement_keys?: (string | null | undefined)[];
  correct_option_ids?: string[];
}): string {
  if (input.question_type === "kompleks_benar_salah") {
    return (input.statement_keys ?? [])
      .map((key) => (key === "Benar" ? "B" : key === "Salah" ? "S" : "?"))
      .join(",");
  }
  if (input.question_type === "kompleks_jawaban_ganda") {
    return [...(input.correct_option_ids ?? [])]
      .map((id) => id.trim().toUpperCase())
      .filter(Boolean)
      .sort()
      .join(",");
  }
  return (input.correct_answer ?? "").trim().toUpperCase();
}

/** "B"/"S"/"Benar"/"Salah" (apa pun kapitalisasinya) -> "Benar"/"Salah". */
export function normalizeTrueFalseKey(
  value: unknown
): TrueFalseValue | null {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "benar" || text === "b" || text === "true" || text === "1") {
    return "Benar";
  }
  if (text === "salah" || text === "s" || text === "false" || text === "0") {
    return "Salah";
  }
  return null;
}

/** Jawaban klien untuk satu soal. */
export type TkaAnswer =
  | string // PG: id opsi ("A")
  | string[] // Benar/Salah: ["Benar","Salah","Benar"]; Jawaban Ganda: ["A","C"]
  | null
  | undefined;

export interface GradeResult {
  /** Benar menurut aturan all-or-nothing (yang dihitung ke skor). */
  isCorrect: boolean;
  /** Poin yang diperoleh soal ini (0–1). Benar/Salah: pecahan per pernyataan. */
  earned: number;
  max: number;
  /** Benar/Salah: kebenaran per pernyataan, sejajar `statements`. */
  perStatement?: boolean[];
  /** Jawaban Ganda: berapa jawaban benar yang terpilih. */
  selectedCorrectCount?: number;
  /** Jawaban Ganda: berapa jawaban benar yang seharusnya dipilih. */
  totalCorrectCount?: number;
  /** true bila jawaban belum lengkap (mis. baru 2 dari 3 pernyataan). */
  incomplete: boolean;
}

const notAnswered: GradeResult = {
  isCorrect: false,
  earned: 0,
  max: 1,
  incomplete: true,
};

function gradeTrueFalse(
  question: TkaQuestion,
  answer: string[]
): GradeResult {
  const statements = question.statements ?? [];
  const keys = question.correct_answers ?? [];
  if (statements.length === 0 || keys.length !== statements.length) {
    return { ...notAnswered, incomplete: false };
  }
  if (
    answer.length !== statements.length ||
    answer.some((value) => value !== "Benar" && value !== "Salah")
  ) {
    return { ...notAnswered, perStatement: undefined };
  }
  const perStatement = statements.map(
    (_statement, index) => answer[index] === keys[index]
  );
  const correctCount = perStatement.filter(Boolean).length;
  return {
    isCorrect: correctCount === statements.length,
    earned: correctCount / statements.length,
    max: 1,
    perStatement,
    incomplete: false,
  };
}

function gradeMultipleAnswers(
  question: TkaQuestion,
  answer: string[]
): GradeResult {
  const keySet = new Set(
    (question.correct_answers ?? []).map((id) =>
      id.trim().toUpperCase()
    )
  );
  if (keySet.size === 0) {
    return { ...notAnswered, incomplete: false };
  }
  const picked = [...new Set(answer.map((id) => id.trim().toUpperCase()))]
    .filter(Boolean)
    .sort();
  if (picked.length === 0) return { ...notAnswered };
  const selectedCorrectCount = picked.filter((id) => keySet.has(id)).length;
  const isCorrect =
    picked.length === keySet.size &&
    picked.every((id) => keySet.has(id));
  return {
    isCorrect,
    earned: isCorrect ? 1 : 0,
    max: 1,
    selectedCorrectCount,
    totalCorrectCount: keySet.size,
    incomplete: false,
  };
}

/**
 * Nilai satu jawaban. Aturan all-or-nothing untuk `isCorrect`;
 * `earned` pecahan hanya untuk Benar/Salah (info latihan).
 */
export function gradeQuestion(
  question: TkaQuestion,
  answer: TkaAnswer
): GradeResult {
  if (answer === null || answer === undefined) return { ...notAnswered };
  if (question.question_type === "kompleks_benar_salah") {
    if (!Array.isArray(answer)) return { ...notAnswered, incomplete: false };
    return gradeTrueFalse(question, answer);
  }
  if (question.question_type === "kompleks_jawaban_ganda") {
    if (!Array.isArray(answer)) return { ...notAnswered, incomplete: false };
    return gradeMultipleAnswers(question, answer);
  }
  if (typeof answer !== "string" || !answer.trim()) {
    return { ...notAnswered };
  }
  const isCorrect =
    answer.trim().toUpperCase() ===
    (question.correct_answer ?? "").trim().toUpperCase();
  return { isCorrect, earned: isCorrect ? 1 : 0, max: 1, incomplete: false };
}

/**
 * Apakah soal sudah dijawab lengkap (dipakai penghitung "dijawab"
 * di halaman attempt & panel skor). Benar/Salah lengkap = 3/3
 * pernyataan terisi; Jawaban Ganda lengkap = minimal 1 dicentang.
 */
export function isQuestionAnswered(
  question: TkaQuestion,
  answer: TkaAnswer
): boolean {
  if (answer === null || answer === undefined) return false;
  if (question.question_type === "kompleks_benar_salah") {
    return (
      Array.isArray(answer) &&
      answer.length === (question.statements ?? []).length &&
      answer.length > 0 &&
      answer.every((value) => value === "Benar" || value === "Salah")
    );
  }
  if (question.question_type === "kompleks_jawaban_ganda") {
    return Array.isArray(answer) && answer.length > 0;
  }
  return typeof answer === "string" && answer.trim() !== "";
}

/**
 * Urutkan kuis menanjak Level 1 → 5 (stabil: urutan semula dipertahankan
 * di dalam satu level). Soal tanpa level diletakkan paling akhir.
 * Komposisi latihan GradeUp: 1–2 L1, 3–4 L2, 5–6 L3, 7–8 L4, 9–10 L5.
 */
export function sortQuizByLevel<T extends { level?: number | null }>(
  questions: T[]
): T[] {
  return [...questions]
    .map((question, index) => ({ question, index }))
    .sort((a, b) => {
      const levelA = a.question.level ?? 99;
      const levelB = b.question.level ?? 99;
      if (levelA !== levelB) return levelA - levelB;
      return a.index - b.index;
    })
    .map(({ question }) => question);
}

/* ------------------------------------------------------------------ */
/* Validasi (dipakai form admin & impor Excel)                         */
/* ------------------------------------------------------------------ */

export interface ComplexQuestionInput {
  question_type: QuestionType;
  question_text: string;
  /** Opsi A–D (PG & Jawaban Ganda; kosong untuk Benar/Salah). */
  options: ComplexOption[];
  /** Kunci PG ("A"). */
  correct_answer: string;
  /** Benar/Salah: tepat 3 pernyataan. */
  statements: ComplexStatement[];
  /** Benar/Salah: kunci per pernyataan ("Benar"/"Salah"). */
  statement_keys: (string | null | undefined)[];
  /** Jawaban Ganda: id opsi yang benar. */
  correct_option_ids: string[];
}

/**
 * Validasi khusus soal kompleks. Mengembalikan daftar pesan kesalahan
 * Bahasa Indonesia (kosong = lolos). Pilihan Ganda tidak divalidasi
 * di sini — tetap memakai `validateQuestionOptions` yang lama.
 */
export function validateComplexQuestion(
  input: ComplexQuestionInput
): string[] {
  const errors: string[] = [];

  if (input.question_type === "kompleks_benar_salah") {
    if (input.statements.length !== 3) {
      errors.push(
        `Soal Benar/Salah harus punya tepat 3 pernyataan (saat ini ${input.statements.length}).`
      );
    }
    input.statements.forEach((statement, index) => {
      if (!statement.text.trim()) {
        errors.push(`Pernyataan ${index + 1} masih kosong.`);
      }
    });
    const texts = input.statements.map((s) =>
      s.text.trim().toLowerCase()
    );
    for (let i = 0; i < texts.length; i += 1) {
      for (let j = i + 1; j < texts.length; j += 1) {
        if (texts[i] && texts[i] === texts[j]) {
          errors.push(
            `Pernyataan ${i + 1} dan ${j + 1} sama persis. Ubah salah satunya.`
          );
        }
      }
    }
    input.statement_keys.forEach((key, index) => {
      if (normalizeTrueFalseKey(key) === null) {
        errors.push(
          `Kunci pernyataan ${index + 1} harus Benar atau Salah.`
        );
      }
    });
    return errors;
  }

  if (input.question_type === "kompleks_jawaban_ganda") {
    const filled = input.options.filter((option) => option.text.trim());
    if (filled.length < 3) {
      errors.push(
        `Minimal 3 pilihan jawaban harus diisi (saat ini ${filled.length} pilihan yang terisi).`
      );
    }
    const filledIds = new Set(filled.map((option) => option.id));
    const correct = [...new Set(
      input.correct_option_ids.map((id) => id.trim().toUpperCase())
    )].filter(Boolean);
    if (correct.length < 2) {
      errors.push(
        "Soal Jawaban Ganda harus punya minimal 2 jawaban yang benar (pilih semua yang benar)."
      );
    }
    if (correct.length > 0 && correct.length >= filled.length) {
      errors.push(
        "Soal Jawaban Ganda tidak boleh semua pilihannya benar — harus ada pilihan yang salah."
      );
    }
    correct.forEach((id) => {
      if (!filledIds.has(id)) {
        errors.push(
          `Jawaban benar ${id} menunjuk pilihan yang masih kosong.`
        );
      }
    });
    return errors;
  }

  return errors;
}

/* ------------------------------------------------------------------ */
/* Konversi baris Supabase <-> bentuk klien                            */
/* ------------------------------------------------------------------ */

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseOptions(value: unknown): ComplexOption[] {
  return parseJsonArray(value).map((option, index) => {
    if (typeof option === "object" && option !== null) {
      const record = option as Record<string, unknown>;
      return {
        id: String(record.id ?? String.fromCharCode(65 + index)).toUpperCase(),
        text: String(record.text ?? ""),
      };
    }
    return { id: String.fromCharCode(65 + index), text: String(option ?? "") };
  });
}

function parseStatements(value: unknown): ComplexStatement[] {
  return parseJsonArray(value).map((statement, index) => {
    if (typeof statement === "object" && statement !== null) {
      const record = statement as Record<string, unknown>;
      return {
        id: String(record.id ?? String(index + 1)),
        text: String(record.text ?? ""),
      };
    }
    return { id: String(index + 1), text: String(statement ?? "") };
  });
}

function parseStringArray(value: unknown): string[] | null {
  const arr = parseJsonArray(value);
  if (arr.length === 0) return null;
  return arr.map((item) => String(item));
}

/** Normalisasi satu baris tabel `questions` (atau snapshot ujian). */
export function fromDbRow(row: Record<string, unknown>): TkaQuestion {
  const question_type = normalizeQuestionType(row.question_type);
  return {
    id: String(row.id ?? ""),
    category: String(row.category ?? ""),
    grade:
      typeof row.grade === "number"
        ? row.grade
        : row.grade === null || row.grade === undefined
          ? null
          : Number(row.grade) || null,
    question_text: String(row.question_text ?? ""),
    image_url:
      typeof row.image_url === "string" ? row.image_url : null,
    image_alt:
      typeof row.image_alt === "string" ? row.image_alt : null,
    question_type,
    level:
      typeof row.level === "number"
        ? row.level
        : row.level === null || row.level === undefined
          ? null
          : Number(row.level) || null,
    indicator:
      typeof row.indicator === "string" ? row.indicator : null,
    options: parseOptions(row.options),
    correct_answer: String(row.correct_answer ?? ""),
    correct_answers: parseStringArray(row.correct_answers),
    statements: parseStatements(row.statements),
    explanation:
      typeof row.explanation === "string" ? row.explanation : null,
  };
}

/**
 * Payload insert/update tabel `questions` dari input admin.
 * Benar/Salah: `options` dikosongkan (tidak dipakai), kunci kanonis
 * "B,S,B" tetap ditulis ke `correct_answer` agar ekspor lama kebaca.
 */
export function toDbPayload(input: ComplexQuestionInput & {
  category: string;
  level?: number | null;
  indicator?: string | null;
  explanation?: string | null;
  image_url?: string | null;
  image_alt?: string | null;
}): Record<string, unknown> {
  const imageUrl = input.image_url?.trim() || null;
  const image = {
    image_url: imageUrl,
    image_alt: imageUrl ? input.image_alt?.trim() || null : null,
  };
  const canonical = canonicalCorrectAnswer(input);
  if (input.question_type === "kompleks_benar_salah") {
    return {
      category: input.category,
      question_text: input.question_text.trim(),
      options: [],
      correct_answer: canonical,
      correct_answers: input.statement_keys.map(
        (key) => normalizeTrueFalseKey(key) ?? "Benar"
      ),
      statements: input.statements.map((statement, index) => ({
        id: String(index + 1),
        text: statement.text.trim(),
      })),
      question_type: "kompleks_benar_salah",
      level: input.level ?? null,
      indicator: input.indicator?.trim() || null,
      explanation: input.explanation?.trim() || null,
      ...image,
    };
  }
  if (input.question_type === "kompleks_jawaban_ganda") {
    const correct = [...new Set(
      input.correct_option_ids.map((id) => id.trim().toUpperCase())
    )]
      .filter(Boolean)
      .sort();
    return {
      category: input.category,
      question_text: input.question_text.trim(),
      options: input.options
        .filter((option) => option.text.trim())
        .map((option) => ({ id: option.id, text: option.text.trim() })),
      correct_answer: canonical,
      correct_answers: correct,
      statements: [],
      question_type: "kompleks_jawaban_ganda",
      level: input.level ?? null,
      indicator: input.indicator?.trim() || null,
      explanation: input.explanation?.trim() || null,
      ...image,
    };
  }
  return {
    category: input.category,
    question_text: input.question_text.trim(),
    options: input.options
      .filter((option) => option.text.trim())
      .map((option) => ({ id: option.id, text: option.text.trim() })),
    correct_answer: canonical,
    correct_answers: null,
    statements: [],
    question_type: "pilihan_ganda",
    level: input.level ?? null,
    indicator: input.indicator?.trim() || null,
    explanation: input.explanation?.trim() || null,
    ...image,
  };
}
