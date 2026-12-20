/**
 * Validasi URL gambar pendukung soal (satu sumber kebenaran untuk
 * admin paket ujian, admin checkpoint/evaluasi akhir, dan impor Excel).
 *
 * Aturan hemat & aman:
 * - Database hanya menyimpan URL (teks), bukan berkas/base64.
 * - Hanya https:// — http:// akan diblokir browser sebagai mixed
 *   content di gradeup.web.id sehingga gambar tampak pecah.
 * - Tanpa kredensial di URL, tanpa spasi, maks. 2048 karakter.
 * - Alt text maks. 300 karakter; kosong = memakai alt bawaan
 *   "Gambar pendukung soal" saat ditampilkan ke siswa.
 */

export const QUESTION_IMAGE_URL_MAX_LENGTH = 2048;
export const QUESTION_IMAGE_ALT_MAX_LENGTH = 300;
export const QUESTION_IMAGE_DEFAULT_ALT = "Gambar pendukung soal";

export const normalizeQuestionImageUrl = (
  value: string | null | undefined
): string => (value ?? "").trim();

export const normalizeQuestionImageAlt = (
  value: string | null | undefined
): string => (value ?? "").trim().slice(0, QUESTION_IMAGE_ALT_MAX_LENGTH);

/** Kembalikan pesan kesalahan Bahasa Indonesia, atau null bila valid/kosong. */
export const validateQuestionImageUrl = (
  value: string | null | undefined
): string | null => {
  const url = normalizeQuestionImageUrl(value);
  if (!url) return null;
  if (url.length > QUESTION_IMAGE_URL_MAX_LENGTH) {
    return `URL gambar terlalu panjang (maks. ${QUESTION_IMAGE_URL_MAX_LENGTH} karakter).`;
  }
  if (/\s/.test(url)) {
    return "URL gambar tidak boleh mengandung spasi. Salin ulang tautan gambarnya.";
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "URL gambar tidak valid. Tempel tautan lengkap yang diawali https://";
  }
  if (parsed.protocol !== "https:") {
    return "URL gambar harus diawali https:// agar tidak diblokir browser (gambar http akan tampak pecah).";
  }
  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    return "URL gambar tidak valid: nama domain gambar tidak ditemukan.";
  }
  if (parsed.username || parsed.password) {
    return "URL gambar tidak boleh mengandung nama pengguna/kata sandi.";
  }
  return null;
};

export const isValidQuestionImageUrl = (
  value: string | null | undefined
): boolean => {
  const url = normalizeQuestionImageUrl(value);
  return url !== "" && validateQuestionImageUrl(url) === null;
};

/** Nilai siap simpan ke database: URL/alt ternormalisasi atau null. */
export const questionImageForSave = (
  imageUrl: string | null | undefined,
  imageAlt: string | null | undefined
): { image_url: string | null; image_alt: string | null } => {
  const url = normalizeQuestionImageUrl(imageUrl);
  if (!url) return { image_url: null, image_alt: null };
  const alt = normalizeQuestionImageAlt(imageAlt);
  return { image_url: url, image_alt: alt || null };
};
