/**
 * Parser rumus ringan dari teks soal/materi yang sudah tersimpan.
 *
 * Data di database TIDAK diubah. Bentuk mentah yang selama ini
 * tampil apa adanya dikenali saat render saja:
 * - Akar: "√3", "√256", "√(x − 3)", "√(16/25)" -> tanda akar
 *   dengan garis atas (vinculum) menutupi seluruh radikan,
 *   jadi jelas mana yang di dalam akar.
 * - Pecahan berakar/berpangkat: "√3/2" adalah pecahan dengan
 *   pembilang √3 (bukan √(3/2)), "1/√2", "(5√3)/2",
 *   "(√6 + √2)/4", "x^2/2" ditampilkan bertumpuk.
 * - Pangkat: "a^m", "a^(m+n)", "(a^m)^n", "10^-3", "sin^2 x"
 *   -> superskrip.
 * - Subskrip: "log_a b", "log_2 8", "log_(a+b)", "x_1", "a_n"
 *   -> subskrip (basis logaritma tampil kecil di bawah).
 * - Pecahan angka biasa/mixed tetap memakai aturan hati-hati
 *   parseFractionText (tanggal, satuan, URL, penomoran kelas
 *   tidak diubah).
 *
 * Tanpa pustaka matematika (KaTeX/MathJax) agar ringan di HP
 * RAM kecil. Hasil parser dipakai bersama oleh QuestionText
 * (soal/pilihan/pembahasan), node TipTap materi, dan
 * transformasi HTML materi iframe (math-html.ts).
 */

import { parseFractionText } from "./fraction-text.ts";

export type MathSegment =
  | { type: "text"; value: string }
  | {
      type: "fraction";
      /** Bagian bulat bilangan campuran, null untuk pecahan biasa. */
      whole: string | null;
      numerator: MathSegment[];
      denominator: MathSegment[];
      raw: string;
      label: string;
    }
  | { type: "sqrt"; radicand: MathSegment[]; raw: string; label: string }
  | {
      type: "sup";
      base: MathSegment[];
      exponent: MathSegment[];
      raw: string;
      label: string;
    }
  | {
      type: "sub";
      base: MathSegment[];
      subscript: MathSegment[];
      raw: string;
      label: string;
    };

function labelOf(segments: MathSegment[]): string {
  return segments
    .map((segment) => (segment.type === "text" ? segment.value : segment.label))
    .join("")
    .trim();
}

function textSegment(value: string): MathSegment {
  return { type: "text", value };
}

/** Isi kurung seimbang mulai di text[start] === "("; null bila tak tertutup. */
function readParenthesized(
  text: string,
  start: number,
): { inner: string; end: number } | null {
  if (text[start] !== "(") return null;
  let depth = 0;
  for (let i = start; i < text.length && i - start <= 120; i += 1) {
    const ch = text[i];
    if (ch === "\n") return null;
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) {
        const inner = text.slice(start + 1, i);
        return inner.trim() === "" ? null : { inner, end: i + 1 };
      }
    }
  }
  return null;
}

interface Atom {
  segments: MathSegment[];
  end: number;
  /** Mengandung akar/pangkat/subskrip (bukan angka/huruf polos). */
  hasMath: boolean;
  isParen: boolean;
  raw: string;
}

const TRIG_WORDS = ["sin", "cos", "tan", "log", "ln"];

/**
 * Satu atom rumus di posisi start: kelompok kurung, akar,
 * log berbasis, pangkat, angka, atau satu huruf/simbol.
 * Mengembalikan null bila tidak ada atom yang masuk akal.
 */
function readAtom(text: string, start: number): Atom | null {
  const ch = text[start];
  if (!ch) return null;

  // Kelompok kurung: "(5√3)", "(a + b)", "(1 + cos 2x)".
  if (ch === "(") {
    const group = readParenthesized(text, start);
    if (!group) return null;
    // Hanya kelompok yang benar-benar rumus (ada operator/akar/
    // pangkat/subskrip) agar "(3/5)" dan kurung kalimat biasa
    // tidak ikut tertelan sebagai pembilang.
    if (!/[√^_+\-−×·*=<>≤≥]/.test(group.inner)) return null;
    return {
      segments: parseMathText(group.inner),
      end: group.end,
      hasMath: true,
      isParen: true,
      raw: text.slice(start, group.end),
    };
  }

  // Akar: "√3", "√256", "√x", "√(x − 3)", "√(16/25)".
  if (ch === "√") {
    const sqrt = readSqrt(text, start);
    if (!sqrt) return null;
    return maybePower(text, sqrt);
  }

  // Logaritma berbasis / berpangkat: "log_a", "log_2", "sin^2".
  const word = TRIG_WORDS.find(
    (w) =>
      text.startsWith(w, start) &&
      (text[start + w.length] === "_" || text[start + w.length] === "^"),
  );
  if (word) {
    const atom = readSubOrSup(text, start, word);
    if (atom) return atom;
  }

  // Angka polos (boleh desimal koma/titik di tengah).
  const numberMatch = text.slice(start).match(/^\d+(?:[.,]\d+)?/);
  if (numberMatch) {
    const atom: Atom = {
      segments: [textSegment(numberMatch[0])],
      end: start + numberMatch[0].length,
      hasMath: false,
      isParen: false,
      raw: numberMatch[0],
    };
    return maybePower(text, atom);
  }

  // Satu huruf/simbol: "x", "a", "π" (bukan awal kata biasa).
  if (/[A-Za-zπ]/.test(ch) && !/[A-Za-z]/.test(text[start + 1] ?? "")) {
    const atom: Atom = {
      segments: [textSegment(ch)],
      end: start + 1,
      hasMath: false,
      isParen: false,
      raw: ch,
    };
    const withScript = readSubOrSup(text, start, ch) ?? atom;
    return withScript === atom ? maybePower(text, atom) : withScript;
  }

  return null;
}

/** Akar di posisi start (text[start] === "√"). */
function readSqrt(text: string, start: number): Atom | null {
  const next = start + 1;
  // Radikan berkurrung: seluruh isi kurung di dalam akar.
  if (text[next] === "(") {
    const group = readParenthesized(text, next);
    if (!group) return null;
    const radicand = parseMathText(group.inner);
    const raw = text.slice(start, group.end);
    return {
      segments: [
        {
          type: "sqrt",
          radicand,
          raw,
          label: `akar dari ${labelOf(radicand)}`,
        },
      ],
      end: group.end,
      hasMath: true,
      isParen: false,
      raw,
    };
  }
  // Radikan token tunggal: angka ("√256", "√2,5") atau satu huruf
  // ("√x"). Sesudah token, akar berhenti — "√3/2" radikan hanya 3,
  // lalu /2 menjadi penyebut pecahan (lihat readMathFraction).
  const token = text.slice(next).match(/^\d+(?:[.,]\d+)?|^[A-Za-zπ](?![A-Za-z])/);
  if (!token) return null;
  const raw = text.slice(start, next + token[0].length);
  return {
    segments: [
      {
        type: "sqrt",
        radicand: [textSegment(token[0])],
        raw,
        label: `akar ${token[0]}`,
      },
    ],
    end: next + token[0].length,
    hasMath: true,
    isParen: false,
    raw,
  };
}

/** Basis + subskrip/superskrip: "log_a", "x_1", "a^m", "sin^2". */
function readSubOrSup(text: string, start: number, base: string): Atom | null {
  const marker = text[start + base.length];
  if (marker !== "_" && marker !== "^") return null;
  const script = readScript(text, start + base.length + 1);
  if (!script) return null;
  const raw = text.slice(start, script.end);
  const baseSegments = [textSegment(base)];
  const segment: MathSegment =
    marker === "^"
      ? {
          type: "sup",
          base: baseSegments,
          exponent: script.segments,
          raw,
          label: `${base} pangkat ${labelOf(script.segments)}`,
        }
      : {
          type: "sub",
          base: baseSegments,
          subscript: script.segments,
          raw,
          label:
            base === "log"
              ? `log basis ${labelOf(script.segments)}`
              : `${base} sub ${labelOf(script.segments)}`,
        };
  return { segments: [segment], end: script.end, hasMath: true, isParen: false, raw };
}

/**
 * Isi pangkat/subskrip sesudah ^ atau _: kelompok kurung
 * ("a^(m+n)"), bilangan bertanda ("10^-3"), atau satu huruf
 * ("a^m" — huruf berikutnya tetap teks biasa).
 */
function readScript(
  text: string,
  start: number,
): { segments: MathSegment[]; end: number } | null {
  if (text[start] === "(") {
    const group = readParenthesized(text, start);
    if (!group) return null;
    return { segments: parseMathText(group.inner), end: group.end };
  }
  const match = text.slice(start).match(/^-?\d+|^-?[A-Za-zπ](?![A-Za-z])/);
  if (!match) return null;
  return { segments: [textSegment(match[0])], end: start + match[0].length };
}

/** Atom yang mungkin langsung berpangkat: "√3^2", "2^10" sudah di readSubOrSup untuk huruf. */
function maybePower(text: string, atom: Atom): Atom {
  if (text[atom.end] !== "^") return atom;
  const script = readScript(text, atom.end + 1);
  if (!script) return atom;
  const raw = text.slice(atom.end - atom.raw.length, script.end);
  return {
    segments: [
      {
        type: "sup",
        base: atom.segments,
        exponent: script.segments,
        raw,
        label: `${labelOf(atom.segments)} pangkat ${labelOf(script.segments)}`,
      },
    ],
    end: script.end,
    hasMath: true,
    isParen: false,
    raw,
  };
}

/**
 * Pecahan yang pembilang/penyebutnya rumus: "√3/2", "1/√2",
 * "(5√3)/2", "(√6 + √2)/4", "x^2/2", "12/√3".
 * Pecahan angka polos diserahkan ke parseFractionText.
 */
function readMathFraction(text: string, start: number): Atom | null {
  const numerator = readAtom(text, start);
  if (!numerator) return null;

  let slash = numerator.end;
  while (text[slash] === " ") slash += 1;
  if (text[slash] !== "/") return null;
  // Spasi di sekitar garis miring hanya untuk rumus berakar/
  // berkurrung; "12 / 4" tetap tanda bagi biasa.
  const spaced = slash !== numerator.end;
  let denStart = slash + 1;
  while (text[denStart] === " ") denStart += 1;
  // Penyebut trigonometri: "a/sin A", "1/cos x".
  let denominator: Atom | null = null;
  const trig = text
    .slice(denStart)
    .match(/^(sin|cos|tan) ?([A-Za-z]|\d+°?)(?![A-Za-z0-9])/);
  if ((spaced || denStart !== slash + 1) && !numerator.hasMath && !trig) {
    return null;
  }
  if (trig) {
    denominator = {
      segments: [textSegment(`${trig[1]} ${trig[2]}`)],
      end: denStart + trig[0].length,
      hasMath: true,
      isParen: false,
      raw: trig[0],
    };
  } else {
    denominator = readAtom(text, denStart);
  }
  if (!denominator) return null;
  if (!numerator.hasMath && !denominator.hasMath) return null;

  // Jangan menelan tanggal/rasio bertingkat "√3/2/2026" dsb.
  const after = text[denominator.end] ?? "";
  if (/[\p{L}\p{N}_/]/u.test(after)) return null;
  // Penyebut nol bukan pecahan tampilan.
  if (/^0+$/.test(denominator.raw)) return null;

  const raw = text.slice(start, denominator.end);
  return {
    segments: [
      {
        type: "fraction",
        whole: null,
        numerator: numerator.segments,
        denominator: denominator.segments,
        raw,
        label: `${labelOf(numerator.segments)} per ${labelOf(denominator.segments)}`,
      },
    ],
    end: denominator.end,
    hasMath: true,
    isParen: false,
    raw,
  };
}

/** Potongan teks biasa: pecahan angka ditumpuk via aturan lama. */
function expandPlainText(value: string): MathSegment[] {
  return parseFractionText(value).map((segment) =>
    segment.type === "text"
      ? textSegment(segment.value)
      : {
          type: "fraction" as const,
          whole: segment.whole,
          numerator: [textSegment(segment.numerator)],
          denominator: [textSegment(segment.denominator)],
          raw: segment.raw,
          label: segment.label,
        },
  );
}

/**
 * Pecah teks menjadi segmen teks dan rumus. Menggabungkan
 * kembali `raw`/`value` semua segmen menghasilkan teks asli
 * persis (tidak ada karakter yang hilang/berubah).
 */
export function parseMathText(text: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let plain = "";
  const flushPlain = () => {
    if (plain !== "") {
      segments.push(...expandPlainText(plain));
      plain = "";
    }
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    let atom: Atom | null = null;

    if (ch === "√" || ch === "(") {
      atom = readMathFraction(text, i) ?? readAtom(text, i);
      // Kurung kalimat biasa bukan rumus: hanya terima bila
      // menjadi pecahan atau langsung berpangkat "(a+b)^2".
      if (ch === "(" && atom && atom.isParen && text[atom.end] !== "^") {
        atom = null;
      } else if (ch === "(" && atom?.isParen) {
        // Basis kurung tetap berkurung: "(a + b)^2", bukan "a + b^2".
        atom = maybePower(text, {
          ...atom,
          segments: [textSegment("("), ...atom.segments, textSegment(")")],
        });
      }
    } else if (/[A-Za-zπ\d]/.test(ch)) {
      // Awal kata/angka: coba pecahan rumus, log/sub/pangkat.
      // Di tengah kata biasa ("kelas", "course_id") jangan ganggu,
      // kecuali pangkat yang menempel huruf terakhir ("abc^2"
      // selama ini pun dirender c sebagai basis superskrip).
      const atWordStart = !/[\p{L}\p{N}_]/u.test(prev);
      if (atWordStart) {
        atom = readMathFraction(text, i);
        if (!atom) {
          const single = readAtom(text, i);
          if (single?.hasMath) atom = single;
        }
      } else if (text[i + 1] === "^" && /[A-Za-z\d]/.test(ch)) {
        atom = readSubOrSup(text, i, ch);
      }
    } else if ((ch === ")" || ch === "]") && text[i + 1] === "^") {
      // "(a^m)^n": kurung tutup menjadi basis pangkat berikutnya.
      const script = readScript(text, i + 2);
      if (script) {
        const raw = text.slice(i, script.end);
        atom = {
          segments: [
            {
              type: "sup",
              base: [textSegment(ch)],
              exponent: script.segments,
              raw,
              label: `pangkat ${labelOf(script.segments)}`,
            },
          ],
          end: script.end,
          hasMath: true,
          isParen: false,
          raw,
        };
      }
    }

    if (atom && atom.end > i) {
      flushPlain();
      segments.push(...atom.segments);
      i = atom.end;
    } else {
      plain += ch;
      i += 1;
    }
  }
  flushPlain();
  return segments;
}

/** true bila teks mengandung rumus yang dirender khusus. */
export function hasMath(text: string): boolean {
  return parseMathText(text).some((segment) => segment.type !== "text");
}
