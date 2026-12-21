import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Nilai sentinel untuk opsi kategori kosong/null/whitespace.
 * Radix Select melarang value kosong (""), jadi kategori kosong tidak
 * boleh diteruskan apa adanya: labelnya jadi kosong di dropdown.
 * Opsi ini selalu ditampilkan berlabel jelas ("Tanpa kategori") dan
 * pemanggil mencocokkannya lewat matchesFilterOption di bawah.
 */
export const EMPTY_OPTION_VALUE = "__tanpa_kategori__";
export const EMPTY_OPTION_LABEL = "Tanpa kategori";

/**
 * Apakah nilai mentah sebuah baris (mis. course.category yang bisa
 * null/kosong/whitespace dari database) lolos filter terpilih.
 * - selected === allValue  -> semua lolos
 * - selected === EMPTY_OPTION_VALUE -> hanya yang kosong/null/whitespace
 * - selain itu -> cocok persis setelah trim di kedua sisi
 */
export function matchesFilterOption(
  selected: string,
  rawValue: string | null | undefined,
  allValue = "all"
): boolean {
  if (selected === allValue) return true;
  const normalized = rawValue?.trim() ?? "";
  if (selected === EMPTY_OPTION_VALUE) return normalized === "";
  return normalized === selected.trim();
}

interface FilterSelectProps {
  value: string;
  onChange: (value: string) => void;
  /** Boleh berisi null/kosong/whitespace: digabung jadi satu opsi "Tanpa kategori". */
  options: ReadonlyArray<string | null | undefined>;
  allLabel: string;
  /**
   * Nilai opsi "Semua". Default "all". Pemanggil yang memakai sentinel
   * lain (mis. katalog siswa memakai "Semua") WAJIB meneruskannya di
   * sini; bila tidak, nilai terpilih tidak cocok dengan item mana pun
   * dan label dropdown tampil kosong.
   */
  allValue?: string;
  /** Label opsi kategori kosong. Default "Tanpa kategori". */
  emptyLabel?: string;
  className?: string;
}

/** Select dengan opsi "Semua". Nilai "all" dipakai karena Radix tidak mengizinkan value kosong. */
export function FilterSelect({
  value,
  onChange,
  options,
  allLabel,
  allValue = "all",
  emptyLabel = EMPTY_OPTION_LABEL,
  className,
}: FilterSelectProps) {
  const safeAllLabel = allLabel?.trim() || "Semua";
  const safeEmptyLabel = emptyLabel?.trim() || EMPTY_OPTION_LABEL;

  // Normalisasi opsi: trim, buang duplikat dan opsi yang sama dengan
  // nilai "Semua", gabung semua kosong/null/whitespace jadi satu opsi
  // berlabel jelas di akhir. Tidak ada opsi berlabel kosong yang lolos.
  const seen = new Set<string>();
  const namedOptions: string[] = [];
  let hasEmptyOption = false;
  for (const option of options) {
    const normalized = option?.trim() ?? "";
    if (normalized === "") {
      hasEmptyOption = true;
      continue;
    }
    if (normalized === allValue || normalized === EMPTY_OPTION_VALUE) {
      if (normalized === EMPTY_OPTION_VALUE) hasEmptyOption = true;
      continue;
    }
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    namedOptions.push(normalized);
  }

  // Nilai terpilih yang kosong/whitespace dari pemanggil lama juga
  // dinormalisasi agar trigger tidak pernah tampil tanpa label:
  // "" berarti belum memilih ("Semua"), whitespace berarti kategori kosong.
  const normalizedValue =
    value === ""
      ? allValue
      : value.trim() === ""
        ? EMPTY_OPTION_VALUE
        : value.trim();

  return (
    <Select value={normalizedValue} onValueChange={onChange}>
      <SelectTrigger className={cn("sm:w-48", className)} aria-label={safeAllLabel}>
        {/* placeholder: jaring pengaman label bila nilai tidak cocok item mana pun */}
        <SelectValue placeholder={safeAllLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={allValue} className="whitespace-normal break-words">
          {safeAllLabel}
        </SelectItem>
        {namedOptions.map((o) => (
          <SelectItem key={o} value={o} className="whitespace-normal break-words">
            {o}
          </SelectItem>
        ))}
        {hasEmptyOption && (
          <SelectItem
            value={EMPTY_OPTION_VALUE}
            className="whitespace-normal break-words"
          >
            {safeEmptyLabel}
          </SelectItem>
        )}
      </SelectContent>
    </Select>
  );
}
