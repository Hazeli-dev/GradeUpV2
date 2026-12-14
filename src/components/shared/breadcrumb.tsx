import { Link, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface BreadcrumbItem {
  label: string;
  /** Tanpa `to`, item dirender sebagai teks (halaman aktif / induk tanpa halaman). */
  to?: string;
}

/**
 * Breadcrumb bersama GradeUp: tautan induk bisa diklik, halaman aktif
 * ditandai aria-current="page". Di HP daftar boleh membungkus (flex-wrap)
 * dan label panjang membungkus utuh, jadi tidak terpotong.
 */
export function Breadcrumb({
  items,
  className,
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-relaxed sm:text-[13px]">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
              {index > 0 && (
                <ChevronRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-emerald-500/70 dark:text-emerald-400/60"
                />
              )}
              {item.to && !isLast ? (
                <Link
                  to={item.to}
                  className="max-w-full break-words rounded-md px-1 py-0.5 font-medium text-emerald-700 underline-offset-4 transition-colors hover:bg-emerald-100/70 hover:text-emerald-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-100 sm:max-w-[260px]"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={cn(
                    "max-w-full break-words px-1 py-0.5",
                    isLast
                      ? "font-semibold text-emerald-800 dark:text-emerald-200"
                      : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const PUBLIC_LABELS: Record<string, string> = {
  "/about": "Tentang Kami",
  "/features": "Fitur",
  "/courses": "Materi",
  "/exams": "Ujian",
  "/pricing": "Harga",
  "/buku": "Buku Digital",
  "/faq": "FAQ",
  "/contact": "Kontak",
  "/syarat-ketentuan": "Syarat & Ketentuan",
  "/kebijakan-refund": "Kebijakan Refund",
};

const STUDENT_LABELS: Record<string, string> = {
  courses: "Materi Belajar",
  collections: "Koleksi Saya",
  games: "GradeUp Games",
  tka: "Persiapan TKA",
  exams: "Paket Ujian",
  "tka-latihan": "Latihan TKA",
  "learning-schedule": "Pusat Belajar",
  results: "Hasil Belajar",
  achievements: "Pencapaian",
  leaderboard: "Papan Peringkat",
  certificates: "Sertifikatku",
  statistics: "Statistik Belajar",
  activity: "Riwayat Aktivitas",
  settings: "Pengaturan",
  panduan: "Panduan",
};

const ADMIN_LABELS: Record<string, string> = {
  users: "Manajemen Pengguna",
  courses: "Manajemen Materi",
  categories: "Kategori Materi",
  exams: "Paket Ujian",
  questions: "Bank Soal",
  transactions: "Transaksi",
  "premium-plans": "Manajemen Paket Premium",
  promos: "Manajemen Promo",
  referrals: "Referral",
  reports: "Laporan & Analitik",
  gamification: "Gamifikasi",
  announcements: "Manajemen Pengumuman",
  chats: "Chat Siswa",
  settings: "Pengaturan Sistem",
};

const GAME_LABELS: Record<string, string> = {
  "cari-kata": "Cari Kata",
  "detektif-sains": "Detektif Sains",
  "gradeup-adventure": "GradeUp Adventure",
  "matematika-kilat": "Matematika Kilat",
  "teka-teki-silang": "Teka-Teki Silang",
};

const MAPEL_LABELS: Record<string, string> = {
  matematika: "Matematika",
  "bahasa-indonesia": "Bahasa Indonesia",
  "bahasa-inggris": "Bahasa Inggris",
};

const JENJANG_LABELS: Record<string, string> = {
  sd: "SD",
  smp: "SMP",
  sma: "SMA",
};

/** Slug topik TKA -> label terbaca, mis. "bilangan-bulat" -> "Bilangan Bulat". */
function humanizeSlug(slug: string): string {
  let text = slug;
  try {
    text = decodeURIComponent(slug);
  } catch {
    /* biarkan apa adanya */
  }
  const singkatan = new Set([
    "tka", "sd", "smp", "sma", "mi", "mts", "ma", "smk", "kpk", "fpb",
    "bi", "ipa", "ips", "pjok", "pai", "pkn", "ppkn", "ict", "ai",
  ]);
  return text
    .split("-")
    .filter(Boolean)
    .map((word) =>
      singkatan.has(word.toLowerCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

function mapelLabel(slug: string): string {
  return MAPEL_LABELS[slug] ?? humanizeSlug(slug);
}

/**
 * Peta rute -> breadcrumb. Mengembalikan null untuk halaman akar
 * (beranda/overview, breadcrumb satu item tidak berguna), halaman
 * belajar materi (punya breadcrumb judul asli sendiri), dan rute di
 * luar layout (auth, laporan token, verifikasi, 404, pengerjaan
 * ujian) agar token tidak pernah tampil dan fokus tidak terganggu.
 */
export function breadcrumbItemsForPath(pathname: string): BreadcrumbItem[] | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (PUBLIC_LABELS[path]) {
    return [{ label: "Beranda", to: "/" }, { label: PUBLIC_LABELS[path] }];
  }

  const seg = path.split("/").filter(Boolean);

  if (seg[0] === "dashboard") {
    if (seg.length === 1) return null;
    const root: BreadcrumbItem = { label: "Dashboard", to: "/dashboard" };
    const section = seg[1];
    const sectionLabel = STUDENT_LABELS[section];
    if (!sectionLabel) return [root, { label: humanizeSlug(section) }];
    const sectionItem: BreadcrumbItem = {
      label: sectionLabel,
      to: `/dashboard/${section}`,
    };
    if (seg.length === 2) return [root, { label: sectionLabel }];

    if (section === "courses") {
      // /dashboard/courses/:courseId[/learn/:lessonId]
      if (seg[3] === "learn") return null; // breadcrumb judul asli di halaman
      return [root, sectionItem, { label: "Detail Kursus" }];
    }
    if (section === "games") {
      return [root, sectionItem, { label: GAME_LABELS[seg[2]] ?? humanizeSlug(seg[2]) }];
    }
    if (section === "exams") {
      return [root, sectionItem, { label: "Detail Paket Ujian" }];
    }
    if (section === "results") {
      return [
        root,
        sectionItem,
        { label: seg[2] === "ulangi-soal-salah" ? "Ulangi Soal Salah" : "Detail Hasil" },
      ];
    }
    if (section === "tka") {
      // tka/:jenjang[/:mapel[/materi|latihan/:topik[/:level]|/tryout[/:tryout]]]
      const jenjang = seg[2] ?? "";
      const jenjangLabel = JENJANG_LABELS[jenjang];
      if (!jenjangLabel) return [root, sectionItem, { label: humanizeSlug(jenjang) }];
      const jenjangItem: BreadcrumbItem = {
        label: jenjangLabel,
        to: `/dashboard/tka/${jenjang}`,
      };
      if (!seg[3]) return [root, sectionItem, { label: jenjangLabel }];
      const mapelItem: BreadcrumbItem = {
        label: mapelLabel(seg[3]),
        to: `/dashboard/tka/${jenjang}/${seg[3]}`,
      };
      if (!seg[4]) return [root, sectionItem, jenjangItem, { label: mapelLabel(seg[3]) }];
      if (seg[4] === "materi" || seg[4] === "latihan") {
        const kind = seg[4] === "materi" ? "Materi" : "Latihan";
        const items: BreadcrumbItem[] = [
          root,
          sectionItem,
          jenjangItem,
          mapelItem,
          { label: `${kind}: ${humanizeSlug(seg[5] ?? "")}` },
        ];
        if (seg[6]) {
          items[4] = { ...items[4], to: path.split("/").slice(0, -1).join("/") };
          items.push({ label: `Level ${humanizeSlug(seg[6])}` });
        }
        return items;
      }
      if (seg[4] === "tryout") {
        const items: BreadcrumbItem[] = [root, sectionItem, jenjangItem, mapelItem];
        if (seg[5]) {
          items.push(
            { label: "Tryout", to: `/dashboard/tka/${jenjang}/${seg[3]}/tryout` },
            { label: `Tryout ${humanizeSlug(seg[5])}` },
          );
        } else {
          items.push({ label: "Tryout" });
        }
        return items;
      }
      return [root, sectionItem, jenjangItem, mapelItem];
    }
    return [root, sectionItem, { label: humanizeSlug(seg[2]) }];
  }

  if (seg[0] === "admin") {
    if (seg.length === 1) return null;
    const root: BreadcrumbItem = { label: "Admin", to: "/admin" };
    const label = ADMIN_LABELS[seg[1]] ?? humanizeSlug(seg[1]);
    if (seg.length === 2) return [root, { label }];
    return [root, { label, to: `/admin/${seg[1]}` }, { label: humanizeSlug(seg[2]) }];
  }

  return null;
}

/** Breadcrumb otomatis dari rute aktif, untuk dipasang di layout. */
export function RouteBreadcrumb({ className }: { className?: string }) {
  const { pathname } = useLocation();
  const items = breadcrumbItemsForPath(pathname);
  if (!items) return null;
  return <Breadcrumb items={items} className={className} />;
}
