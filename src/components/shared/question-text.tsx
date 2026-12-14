import { Fragment, type ReactNode } from "react";

import { Fraction } from "@/components/shared/fraction";
import { parseFractionText } from "@/lib/fraction-text";
import { cn } from "@/lib/utils";

/**
 * Renderer teks soal/pilihan/pembahasan yang aman.
 *
 * Bank soal GradeUp menyimpan markdown ringan: **tebal**, *miring*,
 * _miring_, `kode`, baris baru, dan daftar sederhana. Komponen ini
 * mem-parsing subset itu menjadi elemen React — TIDAK pernah memakai
 * HTML mentah dari database (anti-XSS), isi soal tidak diubah.
 *
 * Perlindungan matematika:
 * - Tanda * untuk kali tidak dirusak: penanda miring/tebal hanya
 *   dikenali bila pembuka tidak menempel huruf/angka sebelumnya dan
 *   isinya tidak diawali/diakhiri spasi (mis. "3 * 4" dan "3*4*5"
 *   tetap apa adanya).
 * - Garis isian "____________" dan rumus ber-underscore tidak dirusak:
 *   _miring_ hanya dikenali untuk satu underscore berpasangan dengan
 *   isi tanpa underscore dan berbatas kata.
 * - Pecahan "1/2" dan bilangan campuran "1 5/6" ditampilkan
 *   bertumpuk (lihat lib/fraction-text untuk aturan hati-hatinya:
 *   tanggal, satuan km/jam, URL, dan penomoran tidak diubah).
 */

const INLINE_PATTERN =
  /`([^`\n]+)`|\*\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*\*|\*\*([^\s*](?:(?:[^*\n]|\*(?!\*))*[^\s*])?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*|(?<![\p{L}\p{N}_])_([^\s_](?:[^_\n]*[^\s_])?)_(?![\p{L}\p{N}_])/gu;

/** Pangkat mentah "3^3", "x^2", "10^-3" ditampilkan sebagai superskrip. */
function renderExponents(text: string, keyPrefix: string): ReactNode[] {
  const pattern = /([A-Za-z0-9)\]])\^(-?\d+|-?[A-Za-z]|\([^()\n]+\))/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    const [full, base, exponent] = match;
    if (match.index > last) {
      nodes.push(<Fragment key={`${keyPrefix}-e${i++}`}>{text.slice(last, match.index)}</Fragment>);
    }
    nodes.push(
      <Fragment key={`${keyPrefix}-e${i++}`}>
        {base}
        <sup className="text-[0.72em] leading-none">{exponent}</sup>
      </Fragment>,
    );
    last = match.index + full.length;
  }
  if (last < text.length) {
    nodes.push(<Fragment key={`${keyPrefix}-e${i}`}>{text.slice(last)}</Fragment>);
  }
  return nodes.length ? nodes : [text];
}

/** Teks biasa: pecahan ditumpuk dan pangkat jadi superskrip. */
function renderPlainText(text: string, keyPrefix: string): ReactNode[] {
  return parseFractionText(text).flatMap((segment, index) =>
    segment.type === "fraction" ? (
      <Fraction
        key={`${keyPrefix}-f${index}`}
        whole={segment.whole}
        numerator={segment.numerator}
        denominator={segment.denominator}
        label={segment.label}
      />
    ) : (
      renderExponents(segment.value, `${keyPrefix}-p${index}`)
    ),
  );
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let counter = 0;

  // RegExp baru per panggilan: renderInline rekursif untuk isi
  // **tebal**/*miring*, dan RegExp global bersama akan saling
  // menggeser lastIndex sehingga loop luar mengulang match yang
  // sama selamanya (halaman menggantung) pada soal bermarkdown.
  const pattern = new RegExp(INLINE_PATTERN.source, INLINE_PATTERN.flags);
  while ((match = pattern.exec(text)) !== null) {
    const [full, code, boldItalic, bold, italicStar, italicUnderscore] =
      match;
    const start = match.index;

    // Penanda bintang yang menempel huruf/angka sebelumnya adalah
    // tanda kali (mis. "3*4"), bukan markdown — biarkan apa adanya.
    if (full.startsWith("*") && start > 0 && /[\p{L}\p{N}]/u.test(text[start - 1])) {
      continue;
    }

    if (start > lastIndex) {
      nodes.push(
        <Fragment key={`${keyPrefix}-t${counter++}`}>
          {renderPlainText(
            text.slice(lastIndex, start),
            `${keyPrefix}-t${counter}`,
          )}
        </Fragment>,
      );
    }

    const key = `${keyPrefix}-m${counter++}`;
    if (code !== undefined) {
      // Kode ditampilkan sebagai teks biasa tanpa backtick (angka dan
      // rumus di bank soal dibungkus backtick); markdown di dalamnya
      // tidak di-parse, tetapi pecahan tetap ditumpuk.
      nodes.push(<span key={key}>{renderPlainText(code, key)}</span>);
    } else if (boldItalic !== undefined) {
      nodes.push(
        <strong key={key} className="font-bold">
          <em className="italic">{renderInline(boldItalic, key)}</em>
        </strong>,
      );
    } else if (bold !== undefined) {
      nodes.push(
        <strong key={key} className="font-bold">
          {renderInline(bold, key)}
        </strong>,
      );
    } else {
      const italic = italicStar ?? italicUnderscore ?? "";
      nodes.push(
        <em key={key} className="italic">
          {renderInline(italic, key)}
        </em>,
      );
    }

    lastIndex = start + full.length;
  }

  if (lastIndex < text.length) {
    nodes.push(
      <Fragment key={`${keyPrefix}-t${counter++}`}>
        {renderPlainText(text.slice(lastIndex), `${keyPrefix}-t${counter}`)}
      </Fragment>,
    );
  }

  return nodes;
}

function renderLines(lines: string[], keyPrefix: string): ReactNode[] {
  return lines.flatMap((line, index) => {
    const nodes = renderInline(line, `${keyPrefix}-l${index}`);
    return index === 0
      ? nodes
      : [<br key={`${keyPrefix}-br${index}`} />, ...nodes];
  });
}

const BULLET_PATTERN = /^\s*[-•]\s+(.*)$/;
const NUMBERED_PATTERN = /^\s*\d+[.)]\s+(.*)$/;

function renderBlock(block: string, keyPrefix: string): ReactNode {
  const lines = block.split("\n");
  const bulletItems = lines.map((line) => line.match(BULLET_PATTERN)?.[1]);
  const numberedItems = lines.map(
    (line) => line.match(NUMBERED_PATTERN)?.[1],
  );

  if (lines.length > 1 && bulletItems.every((item) => item !== undefined)) {
    return (
      <ul key={keyPrefix} className="list-disc space-y-1 pl-5">
        {bulletItems.map((item, index) => (
          <li key={index}>{renderInline(item ?? "", `${keyPrefix}-b${index}`)}</li>
        ))}
      </ul>
    );
  }

  if (
    lines.length > 1 &&
    numberedItems.every((item) => item !== undefined)
  ) {
    return (
      <ol key={keyPrefix} className="list-decimal space-y-1 pl-5">
        {numberedItems.map((item, index) => (
          <li key={index}>{renderInline(item ?? "", `${keyPrefix}-n${index}`)}</li>
        ))}
      </ol>
    );
  }

  return <p key={keyPrefix}>{renderLines(lines, keyPrefix)}</p>;
}

export function QuestionText({
  text,
  className,
  inline = false,
}: {
  text: string | null | undefined;
  className?: string;
  /** true untuk pilihan jawaban/label: tanpa paragraf, baris baru tetap. */
  inline?: boolean;
}) {
  const value = (text ?? "").replace(/\r\n?/g, "\n");

  if (inline) {
    return (
      <span className={className}>
        {renderLines(value.split("\n"), "qi")}
      </span>
    );
  }

  const blocks = value.split(/\n{2,}/).filter((block) => block.trim() !== "");

  return (
    <div className={cn("[&>p+p]:mt-3 [&>ul]:mt-2 [&>ol]:mt-2", className)}>
      {blocks.map((block, index) => renderBlock(block, `q${index}`))}
    </div>
  );
}
