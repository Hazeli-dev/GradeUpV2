import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Logo GradeUp pilihan user (9 Des 2026): huruf G membulat hijau
 * emerald dengan panah oranye-emas ukuran sedang meluncur diagonal
 * naik keluar dari celah G — intinya "UP", terasa bergerak.
 * Digambar ulang sebagai vektor bersih; panahnya beranimasi meluncur
 * naik halus (kelas .gradeup-logo-arrow di index.css), hover logo
 * mempercepatnya sekali, prefers-reduced-motion membuatnya diam.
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
        {/* Huruf G membulat */}
        <path
          d="M46.5 20.5A17.5 17.5 0 1 0 49.5 38H36"
          fill="none"
          stroke="#046c4e"
          strokeWidth="9.5"
          strokeLinecap="butt"
        />
        {/* Panah oranye meluncur naik */}
        <g className="gradeup-logo-arrow">
          <path
            d="M25 43 L43.5 24.5 M35.5 20.5 H46 V31"
            fill="none"
            stroke="#f5a623"
            strokeWidth="7"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
        </g>
      </svg>
    </span>
  );
}

export function Logo({ to = "/", compact = false, className }: { to?: string; compact?: boolean; className?: string }) {
  return (
    <Link to={to} className={cn("group flex items-center gap-2.5 font-extrabold tracking-tight", className)} aria-label="GradeUp">
      <LogoMark />
      {!compact && (
        <span className="text-lg">
          Grade<span className="text-gradient">Up</span>
        </span>
      )}
    </Link>
  );
}
