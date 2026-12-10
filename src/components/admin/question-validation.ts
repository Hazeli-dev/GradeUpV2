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
