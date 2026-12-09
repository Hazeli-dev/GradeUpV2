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
        {/* Huruf G membulat (pusat 29,37, jari-jari 18, celah kanan-atas) */}
        <path
          d="M43.2 25.9A18 18 0 1 0 46.7 40.1"
          fill="none"
          stroke="#046c4e"
          strokeWidth="10.5"
          strokeLinecap="butt"
        />
        <path d="M47 40H35" fill="none" stroke="#046c4e" strokeWidth="10.5" />
        {/* Panah oranye satu batang utuh: ekor di dalam ruang G
            kiri-bawah, batang diagonal melintas celah G, kepala
            keluar kanan-atas — persis model gambar pilihan user. */}
        <g className="gradeup-logo-arrow">
          <polygon
            points="21.5,39.5 40.5,20.5 35.9,18.7 54,12 47.3,30.1 45.5,25.5 26.5,44.5"
            fill="#f5a623"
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
