import { AlertCircle, AlertTriangle } from "lucide-react";

interface ExcelImportReportProps {
  /** Laporan per baris yang ditolak (tidak ikut diimpor). */
  errors: string[];
  /** Peringatan simbol per baris; barisnya tetap diimpor. */
  warnings: string[];
  className?: string;
}

/**
 * Laporan hasil impor Excel soal: baris cacat ditolak satu per
 * satu dengan alasan Bahasa Indonesia, sedangkan baris yang baik
 * tetap masuk. Peringatan simbol ditampilkan terpisah karena
 * tidak memblokir, sama seperti peringatan simbol di form.
 */
export function ExcelImportReport({
  errors,
  warnings,
  className,
}: ExcelImportReportProps) {
  if (errors.length === 0 && warnings.length === 0) return null;

  return (
    <div className={`space-y-3 ${className ?? ""}`}>
      {errors.length > 0 && (
        <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
          <div className="flex items-center gap-2 font-semibold text-destructive">
            <AlertCircle className="h-4 w-4" />
            Baris berikut ditolak dan tidak ikut diimpor
          </div>

          <div className="max-h-48 space-y-1 overflow-y-auto text-sm">
            {errors.map((error, index) => (
              <p key={index}>{error}</p>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            Perbaiki baris tersebut di file Excel, lalu impor kembali
            hanya baris yang ditolak agar soal yang sudah masuk tidak
            terduplikat.
          </p>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
          <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4" />
            Peringatan simbol (baris tetap diimpor)
          </div>

          <div className="max-h-48 space-y-1 overflow-y-auto text-sm text-amber-800 dark:text-amber-200">
            {warnings.map((warning, index) => (
              <p key={index}>{warning}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
