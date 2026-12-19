/**
 * Transformasi rumus mentah di HTML materi (iframe sandbox).
 *
 * Materi TKA SMA dan kursus reguler tersimpan sebagai HTML
 * mandiri di node codePreview. Teks seperti "a^m", "log_a",
 * dan "√3/2" selama ini tampil mentah/ambigu di iframe.
 * Fungsi ini hanya menyentuh simpul teks di luar tag:
 * atribut, <style>, <script>, <code>, <pre>, <textarea>,
 * <title>, komentar, dan SVG dibiarkan persis. Entitas HTML
 * yang sudah ada (&bull;, &minus;, ...) tidak di-decode,
 * jadi tidak ada karakter yang berubah selain pembungkus
 * rumus yang ditambahkan. Keamanan iframe tidak berubah:
 * tidak ada skrip/atribut event yang disisipkan, hanya
 * <span>/<sup>/<sub> berkelas gu-* dengan label aksesibel
 * yang di-escape.
 */

import { parseMathText, type MathSegment } from "./math-text.ts";

/** CSS rumus untuk disuntik ke dokumen iframe materi. */
export const MATH_HTML_CSS = `
.gu-fraction{display:inline-block;margin:0 .12em;vertical-align:middle;line-height:1;white-space:nowrap}
.gu-fraction__inner{display:inline-flex;align-items:center;gap:.16em}
.gu-fraction__whole{line-height:1}
.gu-fraction__stack{display:inline-flex;flex-direction:column;align-items:center;text-align:center}
.gu-fraction__num,.gu-fraction__den{font-size:.82em;line-height:1.12;padding:0 .24em}
.gu-fraction__num{border-bottom:.1em solid currentColor;padding-bottom:.05em}
.gu-fraction__den{padding-top:.05em}
.gu-sqrt{display:inline-flex;align-items:flex-start;white-space:nowrap}
.gu-sqrt__sign{line-height:1.15}
.gu-sqrt--tall .gu-sqrt__sign{font-size:1.55em;line-height:1}
.gu-sqrt__radicand{border-top:.09em solid currentColor;padding:.06em .16em 0 .08em;line-height:1.15}
.gu-sup{font-size:.72em;line-height:0;vertical-align:super}
.gu-sub{font-size:.72em;line-height:0;vertical-align:sub}
`;

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function segmentsToHtml(segments: MathSegment[]): string {
  return segments
    .map((segment) => {
      switch (segment.type) {
        case "text":
          // Teks asli dari HTML materi: entitas dipertahankan.
          return segment.value;
        case "fraction":
          return (
            `<span class="gu-fraction" role="math" aria-label="${escapeAttribute(segment.label)}">` +
            `<span aria-hidden="true" class="gu-fraction__inner">` +
            (segment.whole
              ? `<span class="gu-fraction__whole">${escapeAttribute(segment.whole)}</span>`
              : "") +
            `<span class="gu-fraction__stack">` +
            `<span class="gu-fraction__num">${segmentsToHtml(segment.numerator)}</span>` +
            `<span class="gu-fraction__den">${segmentsToHtml(segment.denominator)}</span>` +
            `</span></span></span>`
          );
        case "sqrt": {
          const tall = segment.radicand.some((s) => s.type === "fraction");
          return (
            `<span class="gu-sqrt${tall ? " gu-sqrt--tall" : ""}" role="math" aria-label="${escapeAttribute(segment.label)}">` +
            `<span aria-hidden="true" class="gu-sqrt__sign">√</span>` +
            `<span aria-hidden="true" class="gu-sqrt__radicand">${segmentsToHtml(segment.radicand)}</span>` +
            `</span>`
          );
        }
        case "sup":
          return `${segmentsToHtml(segment.base)}<sup class="gu-sup">${segmentsToHtml(segment.exponent)}</sup>`;
        case "sub":
          return `${segmentsToHtml(segment.base)}<sub class="gu-sub">${segmentsToHtml(segment.subscript)}</sub>`;
        default:
          return "";
      }
    })
    .join("");
}

const SKIP_TAGS = new Set([
  "style",
  "script",
  "code",
  "pre",
  "textarea",
  "title",
  "svg",
  "math",
]);

/**
 * Render rumus mentah pada simpul teks HTML materi.
 * Tag dan atribut tidak pernah diubah.
 */
export function renderMathInHtml(html: string): string {
  // Tokenisasi tag yang menghormati tanda kutip atribut dan komentar.
  const tokenPattern =
    /<!--[\s\S]*?-->|<[^>]*?(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+/g;
  let result = "";
  let skipDepth = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(html)) !== null) {
    const token = match[0];
    if (token.startsWith("<")) {
      const tagMatch = token.match(/^<\s*(\/?)\s*([A-Za-z][A-Za-z0-9-]*)/);
      if (tagMatch && SKIP_TAGS.has(tagMatch[2].toLowerCase())) {
        if (tagMatch[1] === "/") {
          skipDepth = Math.max(0, skipDepth - 1);
        } else if (!token.endsWith("/>")) {
          skipDepth += 1;
        }
      }
      result += token;
      continue;
    }
    if (skipDepth > 0) {
      result += token;
      continue;
    }
    // Entitas akar dinormalkan ke karakter √ agar ikut dirender;
    // entitas lain dibiarkan apa adanya.
    const normalized = token
      .replace(/&radic;/g, "√")
      .replace(/&#8730;/g, "√")
      .replace(/&#x221a;/gi, "√");
    result += segmentsToHtml(parseMathText(normalized));
  }
  return result;
}
