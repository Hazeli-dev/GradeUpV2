import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  isValidQuestionImageUrl,
  normalizeQuestionImageAlt,
  normalizeQuestionImageUrl,
  QUESTION_IMAGE_DEFAULT_ALT,
} from "@/utils/question-image";

/**
 * Gambar pendukung soal untuk siswa (ujian, latihan TKA, checkpoint,
 * review hasil, ulangi soal salah, Adventure).
 *
 * - Responsif HP: lebar maks. 100% wadah, tinggi dibatasi, object-contain
 *   (diagram/tabel tidak terpotong, tidak meluber).
 * - compact (dialog hasil/review): tinggi maks. min(40vh, 320px) agar
 *   gambar potret tidak mendominasi dialog; bawaan halaman penuh
 *   (ujian/checkpoint/TKA/review/ulangi salah) tetap 520px.
 * - loading="lazy" + decoding="async" agar tidak menahan soal tampil.
 * - Alt text dari admin; kosong memakai alt bawaan yang bermakna.
 * - URL invalid/gagal dimuat: kotak penjelasan, bukan ikon gambar pecah,
 *   dan alt text tetap terbaca agar siswa tahu gambar apa yang hilang.
 */
export function QuestionImage({
  src,
  alt,
  className,
  compact = false,
}: {
  src: string | null | undefined;
  alt?: string | null;
  className?: string;
  /** Batasi tinggi lebih ketat untuk dialog hasil/review. */
  compact?: boolean;
}) {
  const url = normalizeQuestionImageUrl(src);
  const altText = normalizeQuestionImageAlt(alt) || QUESTION_IMAGE_DEFAULT_ALT;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url) return null;

  if (failed || !isValidQuestionImageUrl(url)) {
    return (
      <div
        role="img"
        aria-label={altText}
        className={cn(
          "flex min-h-24 items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/30 p-5 text-center text-sm text-muted-foreground",
          className
        )}
      >
        <ImageOff className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>
          Gambar soal tidak dapat dimuat. ({altText})
        </span>
      </div>
    );
  }

  return (
    <figure
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-muted/20 p-2 sm:p-3",
        className
      )}
    >
      <img
        src={url}
        alt={altText}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn(
          "mx-auto h-auto w-auto max-w-full rounded-xl object-contain",
          compact ? "max-h-[min(40vh,320px)]" : "max-h-[520px]"
        )}
      />
      <figcaption className="mt-2 text-center text-xs text-muted-foreground">
        {altText}
      </figcaption>
    </figure>
  );
}
