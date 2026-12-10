import { AlertTriangle } from "lucide-react";

/**
 * Pola simbol mentah yang tidak dirender untuk siswa, sehingga akan
 * tampil apa adanya di layar siswa:
 * - `^`      : pangkat mentah, mis. "c^2" (seharusnya "c²")
 * - `$...$`  : pola LaTeX/dolar, mis. "$CO_2$" (seharusnya "CO₂")
 * - `&lt;`   : entitas HTML (seharusnya "<")
 */
const RAW_SYMBOL_PATTERN = /\^|\$[^$\n]+\$|&lt;/i;

export const hasRawSymbol = (
  value: string | null | undefined
): boolean => !!value && RAW_SYMBOL_PATTERN.test(value);

interface SymbolWarningProps {
  /** Teks yang diperiksa; peringatan tampil bila salah satunya mengandung simbol mentah. */
  values: Array<string | null | undefined>;
  className?: string;
}

/**
 * Peringatan kuning (tidak memblokir simpan) untuk form admin soal.
 * Dipakai bersama oleh form bank soal, form soal paket ujian, dan
 * form soal checkpoint materi agar aturan deteksinya konsisten.
 */
export function SymbolWarning({ values, className }: SymbolWarningProps) {
  if (!values.some(hasRawSymbol)) return null;

  return (
    <p
      role="status"
      className={`flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200 ${
        className ?? ""
      }`}
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        Simbol ini akan tampil apa adanya ke siswa, pakai simbol asli
        seperti ² × ÷ √
      </span>
    </p>
  );
}
