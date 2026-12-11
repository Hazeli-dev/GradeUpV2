/**
 * Parser pecahan dari teks soal/materi yang sudah tersimpan.
 *
 * Data di database TIDAK diubah: teks seperti "1/2" dan bilangan
 * campuran "1 5/6" hanya dikenali saat render, lalu ditampilkan
 * bertumpuk (pembilang di atas garis, penyebut di bawah) oleh
 * QuestionText / node TipTap pecahan. Tanpa pustaka matematika
 * (KaTeX/MathJax) agar ringan di HP RAM kecil.
 *
 * Aturan hati-hati — pola berikut TIDAK diubah:
 * - Tanggal: "11/12/2026" (diikuti "/angka") dan "12/2026"
 *   (penyebut 4 digit / tahun).
 * - Satuan & kata: "km/jam", "SD/MI" (pembilang/penyebut harus angka).
 * - URL/identitas: "gradeup.web.id/1/2", "a1/2", "1/2kg"
 *   (menempel huruf/angka/garis miring di kiri atau kanan).
 * - Desimal & skala: "1,5/2", "1/2,5", "1/100.000".
 * - Konteks bukan pecahan: "kelas 5/6" (kata penanda di depan)
 *   dan idiom "24/7". "bab 3 1/2"/"soal 1 5/6" tidak dibaca
 *   bilangan campuran; pecahan sederhananya saja yang ditumpuk.
 * - Pembagian ber-spasi "12 / 4" dibiarkan apa adanya (tanda bagi).
 * - Angka berawalan nol "01/02" (mirip tanggal/kode) dibiarkan.
 *
 * Yang diubah:
 * - Pecahan biasa/tidak murni: "1/2", "7/4", "15/6", "2/4 = 1/2".
 * - Bilangan campuran: "1 5/6" (bulat di kiri, pecahan bertumpuk
 *   di kanan) — pembilang harus lebih kecil dari penyebut.
 * Batas digit (pembilang/bulat 1–3, penyebut 1–4 khusus kelipatan
 * 100 di atas 999) cukup untuk soal SD–SMA dan sekaligus menolak
 * tahun/nomor telepon/kode panjang.
 */

export type FractionSegment =
  | { type: "text"; value: string }
  | {
      type: "fraction";
      /** Bagian bulat bilangan campuran, null untuk pecahan biasa. */
      whole: string | null;
      numerator: string;
      denominator: string;
      /** Teks asli persis seperti di database, mis. "1 5/6". */
      raw: string;
      /** Label aksesibel untuk pembaca layar, mis. "1 5 per 6". */
      label: string;
    };

// Kandidat: bilangan campuran dicoba lebih dulu agar "1 5/6" tidak
// terbaca sebagai angka "1" + pecahan "5/6" yang terpisah jauh,
// apalagi menyatu terbaca "15/6".
const CANDIDATE_PATTERN =
  /(\d{1,3})[ \u00A0](\d{1,3})\/(\d{1,4})|(\d{1,3})\/(\d{1,4})/g;

// Kata yang menandakan angka sesudahnya bukan pecahan/bilangan
// campuran, melainkan penomoran (kelas, bab, soal, halaman, ...).
const GUARD_WORDS = new Set([
  "kelas",
  "bab",
  "soal",
  "nomor",
  "no",
  "halaman",
  "tanggal",
  "level",
  "tingkat",
  "grup",
  "kelompok",
  "tim",
  "pukul",
  "versi",
]);

function hasLeadingZero(part: string): boolean {
  return part.length > 1 && part.startsWith("0");
}

function isValidCandidate(
  text: string,
  start: number,
  end: number,
  whole: string | null,
  numerator: string,
  denominator: string,
): boolean {
  const num = Number(numerator);
  const den = Number(denominator);

  if (den < 2) return false;
  // Penyebut 4 digit hanya untuk kelipatan 100 (1/1000, 3/2500);
  // selebihnya dianggap tahun, mis. "12/2026".
  if (den > 999 && den % 100 !== 0) return false;
  if (hasLeadingZero(numerator) || hasLeadingZero(denominator)) return false;
  if (whole !== null) {
    // Bilangan campuran: bulat >= 1 dan pecahannya murni.
    if (Number(whole) < 1 || hasLeadingZero(whole)) return false;
    if (num < 1 || num >= den) return false;
  } else if (`${numerator}/${denominator}` === "24/7") {
    return false; // idiom "24/7", bukan pecahan
  }

  const prev = start > 0 ? text[start - 1] : "";
  const next = end < text.length ? text[end] : "";

  // Menempel huruf/angka/underscore/garis miring: URL, kode,
  // tanggal bertingkat "11/12/2026", satuan "1/2kg" — biarkan.
  if (/[\p{L}\p{N}_/]/u.test(prev)) return false;
  if (/[\p{L}\p{N}_/]/u.test(next)) return false;

  // Desimal/skala Indonesia: "1,5/2", "1/2,5", "1/100.000".
  if ((prev === "." || prev === ",") && /\d/.test(text[start - 2] ?? "")) {
    return false;
  }
  if ((next === "." || next === ",") && /\d/.test(text[end + 1] ?? "")) {
    return false;
  }

  // Kata penanda penomoran tepat di depan (hanya spasi pemisah,
  // tanda baca seperti "Kelas: 1/2" tetap boleh jadi pecahan).
  const before = text.slice(0, start);
  const guardMatch = before.match(/([A-Za-z]+) +$/);
  if (guardMatch && GUARD_WORDS.has(guardMatch[1].toLowerCase())) {
    return false;
  }

  // Bilangan campuran yang didahului angka lain hanya ber-spasi
  // ("2 3 1/2") lebih mungkin daftar angka — pecahan sederhananya
  // saja yang ditumpuk saat pemindaian dilanjutkan.
  if (whole !== null && /\d +$/.test(before)) return false;

  return true;
}

/**
 * Pecah teks menjadi segmen teks biasa dan pecahan.
 * Menggabungkan kembali `raw`/`value` semua segmen menghasilkan
 * teks asli persis (tidak ada karakter yang hilang/berubah).
 */
export function parseFractionText(text: string): FractionSegment[] {
  const segments: FractionSegment[] = [];
  let textStart = 0;
  let searchFrom = 0;

  while (searchFrom < text.length) {
    const pattern = new RegExp(CANDIDATE_PATTERN.source, "g");
    pattern.lastIndex = searchFrom;
    const match = pattern.exec(text);
    if (!match) break;

    const [raw, mWhole, mNum, mDen, sNum, sDen] = match;
    const whole = mWhole ?? null;
    const numerator = mNum ?? sNum;
    const denominator = mDen ?? sDen;
    const start = match.index;
    const end = start + raw.length;

    if (!isValidCandidate(text, start, end, whole, numerator, denominator)) {
      // Lanjut satu karakter sesudah awal kandidat agar pola yang
      // tumpang tindih (mis. pecahan sederhana di dalam calon
      // bilangan campuran yang ditolak) masih bisa dikenali.
      searchFrom = start + 1;
      continue;
    }

    if (start > textStart) {
      segments.push({ type: "text", value: text.slice(textStart, start) });
    }
    segments.push({
      type: "fraction",
      whole,
      numerator,
      denominator,
      raw,
      label: whole
        ? `${whole} ${numerator} per ${denominator}`
        : `${numerator} per ${denominator}`,
    });
    textStart = end;
    searchFrom = end;
  }

  if (textStart < text.length) {
    segments.push({ type: "text", value: text.slice(textStart) });
  }
  return segments;
}

/** true bila teks mengandung minimal satu pecahan yang ditumpuk. */
export function hasFraction(text: string): boolean {
  return parseFractionText(text).some((segment) => segment.type === "fraction");
}
