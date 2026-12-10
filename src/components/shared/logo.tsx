import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Logo GradeUp pilihan user (9 Des 2026): huruf G membulat tebal hijau
 * emerald, palang kanan menyatu mulus dengan lengkung, panah oranye
 * satu batang diagonal dari dalam ruang G melintas celah dengan celah
 * krem tipis, kepala utuh keluar kanan-atas — intinya "UP".
 * Geometri diselaraskan presisi dengan gambar pilihan user dan
 * diverifikasi render berdampingan. Panah beranimasi meluncur
 * keluar-naik lalu kembali (.gradeup-logo-arrow di index.css).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#fef4e8] shadow-glow ring-1 ring-emerald-900/10",
        className,
      )}
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden>
        {/* Lengkung G utuh: pusat 29.5,36 jari-jari 16.75 tebal 8.5 */}
        <path d="M41.9 24.8A16.75 16.75 0 1 0 46.25 36" fill="none" stroke="#046c4e" strokeWidth="8.5" />
        {/* Palang kanan berbentuk baji menyatu dengan lengkung */}
        <polygon points="38.5,32.3 50.5,32.3 50.5,42 48,45.5 45,48 41,40 31.5,40" fill="#046c4e" />
        {/* Panah oranye satu batang, stroke krem = celah tipis dari G */}
        <g className="gradeup-logo-arrow">
          <polygon
            points="21.5,39.5 40.5,20.5 35.9,18.7 54,12 47.3,30.1 45.5,25.5 26.5,44.5"
            fill="#f5a623"
            stroke="#fef4e8"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </span>
  );
}

export function Logo({
  to = "/",
  compact = false,
  variant = "light",
  className,
}: {
  to?: string;
  compact?: boolean;
  /** "dark" untuk latar gelap (sidebar hijau tua): tulisan krem terang. */
  variant?: "light" | "dark";
  className?: string;
}) {
  return (
    <Link to={to} className={cn("group flex items-center gap-2.5 font-extrabold tracking-tight", className)} aria-label="GradeUp">
      <LogoMark />
      {!compact && (
        <span className={cn("text-lg", variant === "dark" && "text-[#fef4e8]")}>
          Grade
          <span className={variant === "dark" ? "text-emerald-300" : "text-gradient"}>Up</span>
        </span>
      )}
    </Link>
  );
}
