import { useEffect, useState } from "react";
import { Image as ImageIcon, ImageOff } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  isValidQuestionImageUrl,
  normalizeQuestionImageAlt,
  normalizeQuestionImageUrl,
  QUESTION_IMAGE_ALT_MAX_LENGTH,
  QUESTION_IMAGE_DEFAULT_ALT,
  validateQuestionImageUrl,
} from "@/utils/question-image";

/**
 * Kolom admin untuk menempel (paste) link gambar pendukung per soal.
 * Dipakai bersama oleh admin paket ujian/bank soal/TKA (tabel
 * `questions`) dan admin checkpoint/evaluasi akhir (tabel
 * `lesson_assessment_questions`) agar perilaku & validasinya sama:
 * paste URL https, isi alt text, lihat pratinjau, dan dapat peringatan
 * jelas bila URL invalid atau gambar gagal dimuat — sebelum disimpan.
 */
export function QuestionImageField({
  idPrefix,
  enabled,
  onEnabledChange,
  imageUrl,
  imageAlt,
  onChange,
  error,
}: {
  idPrefix: string;
  /** Bila diisi, tampilkan sakelar "Tambahkan gambar" (admin paket ujian). */
  enabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  imageUrl: string | null | undefined;
  imageAlt: string | null | undefined;
  onChange: (patch: { image_url: string | null; image_alt: string | null }) => void;
  error?: string | null;
}) {
  const url = normalizeQuestionImageUrl(imageUrl);
  const alt = imageAlt ?? "";
  const urlError = error ?? (url ? validateQuestionImageUrl(url) : null);
  const showFields = enabled === undefined ? true : enabled;
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    setPreviewFailed(false);
  }, [url]);

  return (
    <div className="border-t pt-3">
      {enabled !== undefined && onEnabledChange ? (
        <div className="flex items-center gap-3">
          <Switch
            id={`${idPrefix}-enabled`}
            checked={enabled}
            onCheckedChange={onEnabledChange}
          />
          <Label
            htmlFor={`${idPrefix}-enabled`}
            className="flex cursor-pointer items-center gap-2 font-bold"
          >
            <ImageIcon className="h-4 w-4 text-emerald-600" />
            Tambahkan gambar
          </Label>
        </div>
      ) : (
        <Label className="flex items-center gap-2 font-bold">
          <ImageIcon className="h-4 w-4 text-emerald-600" />
          Gambar pendukung soal (opsional)
        </Label>
      )}

      {showFields && (
        <div className="mt-3 space-y-3">
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-url`} className="font-semibold">
              URL Gambar
            </Label>
            <Input
              id={`${idPrefix}-url`}
              type="url"
              inputMode="url"
              autoComplete="off"
              value={imageUrl ?? ""}
              onChange={(e) =>
                onChange({ image_url: e.target.value, image_alt: alt || null })
              }
              placeholder="Tempel link gambar: https://contoh.com/gambar.jpg"
              className="h-10 rounded-lg bg-background"
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Tempel link gambar yang sudah terunggah (mis. bucket
              material-figures). Hanya tautan https:// yang diterima;
              database hanya menyimpan linknya, bukan berkas gambar.
            </p>
            {urlError && <p className="text-xs text-destructive">{urlError}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-alt`} className="font-semibold">
              Teks alternatif (alt) gambar
            </Label>
            <Input
              id={`${idPrefix}-alt`}
              type="text"
              maxLength={QUESTION_IMAGE_ALT_MAX_LENGTH}
              value={alt}
              onChange={(e) =>
                onChange({
                  image_url: imageUrl ?? null,
                  image_alt: e.target.value,
                })
              }
              placeholder="Mis. Diagram batang penjualan es krim selama 5 hari"
              className="h-10 rounded-lg bg-background"
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Jelaskan isi gambar untuk siswa yang memakai pembaca layar
              dan bila gambar gagal dimuat. Kosong = &ldquo;
              {QUESTION_IMAGE_DEFAULT_ALT}&rdquo;.
            </p>
          </div>

          {url && !urlError && isValidQuestionImageUrl(url) && (
            <div className="rounded-xl border bg-muted/20 p-2">
              <p className="mb-2 text-[10px] font-bold text-muted-foreground">
                PREVIEW GAMBAR
              </p>
              {previewFailed ? (
                <div className="flex min-h-20 items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center text-xs text-destructive">
                  <ImageOff className="h-4 w-4 shrink-0" />
                  <span>
                    Gambar tidak dapat dimuat dari link ini. Periksa linknya
                    sebelum menyimpan — siswa akan melihat kotak kosong.
                  </span>
                </div>
              ) : (
                <img
                  src={url}
                  alt={
                    normalizeQuestionImageAlt(alt) ||
                    QUESTION_IMAGE_DEFAULT_ALT
                  }
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="mx-auto h-auto max-h-64 w-auto max-w-full rounded-lg object-contain"
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
