import { Suspense, useEffect, useState } from "react";
import { lazyWithReload } from "@/lib/chunk-reload";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Sparkles,
  BookOpen,
  Clock3,
  GraduationCap,
  ClipboardList,
  Loader2,
  ChartNoAxesCombined,
  BookMarked,
  Target,
  Award,
  CheckCircle2,
  Play,
  Star,
  Layers3,
  MoveUpRight,
  Lightbulb,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { First100PromoPublicBanner } from "@/components/public/first100-promo-public-banner";
import { faqs, features } from "@/data/marketing";
import { TKA_TOTALS } from "@/data/premium-comparison";
import { useGuestGate } from "@/hooks/use-guest-gate";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useCatalogCounts } from "@/hooks/use-catalog-counts";
import {
  courseThumbnailSrcSet,
  courseThumbnailWebp,
  fallbackToOriginalThumbnail,
} from "@/lib/course-thumbnail";
import { supabase } from "@/lib/supabase";

// Kartu Premium & FAQ berada di bawah lipatan: dimuat sebagai chunk terpisah
// agar tidak membebani bundle awal dan first paint hero (LCP).
const PricingCards = lazyWithReload(() =>
  import("@/components/marketing/pricing-cards").then((m) => ({
    default: m.PricingCards,
  })),
);
const TryFreeQuiz = lazyWithReload(() =>
  import("@/components/public/try-free-quiz").then((m) => ({
    default: m.TryFreeQuiz,
  })),
);
const FaqAccordion = lazyWithReload(() =>
  import("@/components/marketing/faq-accordion").then((m) => ({
    default: m.FaqAccordion,
  })),
);
const DashboardPreview = lazyWithReload(() =>
  import("@/components/public/dashboard-preview").then((m) => ({
    default: m.DashboardPreview,
  })),
);
const DigitalWorkbooks = lazyWithReload(() =>
  import("@/components/public/digital-workbooks").then((m) => ({
    default: m.DigitalWorkbooks,
  })),
);

interface FeaturedCourse {
  id: string;
  title: string;
  description: string | null;
  category: string;
  level: string | null;
  instructor: string;
  premium: boolean | null;
  thumbnail: string | null;
}

interface FeaturedExam {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  subject: string | null;
  type: string | null;
  level: string | null;
  grade: number | null;
  difficulty: string | null;
  price: number | null;
  duration_minutes: number | null;
  total_questions: number | null;
  premium: boolean | null;
}

const formatPrice = (price: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(price);

const hasDescription = (description: string | null) =>
  Boolean(
    description?.trim() &&
    description.trim().toLowerCase() !== "belum ada deskripsi.",
  );

const mutedText = "text-slate-600 dark:text-slate-300";

const headingText = "text-slate-950 dark:text-white";

const cardSurface = "gu-ops-card";

const smooth = "transition-colors duration-300 ease-in-out";

/* ------------------------------------------------------------------ */
/* Dekorasi visual (murni tampilan, tidak interaktif)                  */
/* ------------------------------------------------------------------ */

function HomeStyles() {
  return (
    <style>{`
      @keyframes gu-reveal {
        from { opacity: 0; transform: translate3d(0, 12px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-reveal { animation: gu-reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
      .gu-reveal-delay { animation-delay: 0.12s; }
      @media (prefers-reduced-motion: reduce) {
        .gu-reveal { animation: none !important; }
      }
      /* ===== BERANDA HIDUP (Playful B krem-mint) — khusus beranda,
         dasbor/admin/siswa tidak disentuh. ===== */
      .gu-home { background: #fdf9ee; }
      .dark .gu-home { background: #0a1f19; }
      .gu-home-hero {
        background:
          radial-gradient(circle at 88% 8%, rgba(245,158,11,.20), transparent 34%),
          radial-gradient(circle at 4% 90%, rgba(45,212,191,.22), transparent 40%),
          radial-gradient(rgba(15,118,110,.14) 1.6px, transparent 1.7px),
          linear-gradient(135deg, #fdf6df 0%, #e9f7ec 55%, #d9f2e4 100%);
        background-size: auto, auto, 26px 26px, auto;
      }
      .dark .gu-home-hero {
        background:
          radial-gradient(circle at 88% 8%, rgba(245,158,11,.14), transparent 34%),
          radial-gradient(circle at 4% 90%, rgba(45,212,191,.12), transparent 40%),
          linear-gradient(135deg, #0d2b21 0%, #0a211a 60%, #08231c 100%);
      }
      .gu-home-hero::before, .gu-home-hero::after {
        content: ""; position: absolute; border-radius: 9999px; pointer-events: none;
      }
      .gu-home-hero::before { width: 340px; height: 340px; right: -120px; top: -140px;
        border: 44px solid rgba(16,185,129,.16); }
      .gu-home-hero::after { width: 220px; height: 220px; left: -90px; bottom: -110px;
        border: 34px solid rgba(245,158,11,.18); }
      .gu-home .page-bg-fresh { background: linear-gradient(180deg, #eef8f0, #e2f3e7); }
      .dark .gu-home .page-bg-fresh { background: linear-gradient(180deg, #0c241c, #0a1f19); }
      .gu-home-sec-cream { background: linear-gradient(180deg, #fffdf6, #fdf6df) !important; }
      .gu-home-sec-blue { background: linear-gradient(180deg, #f2f8fd, #e6f2fb) !important; }
      .gu-home-sec-peach { background: linear-gradient(180deg, #fffaf3, #fdeedd) !important; }
      .gu-home-sec-lilac { background: linear-gradient(180deg, #faf8ff, #efeafd) !important; }
      .dark .gu-home-sec-cream, .dark .gu-home-sec-blue,
      .dark .gu-home-sec-peach, .dark .gu-home-sec-lilac { background: #0a1f19 !important; }
      .gu-home .gu-ops-card {
        border-radius: 1.25rem; border-color: rgba(15,118,110,.16);
        box-shadow: 0 2px 4px rgba(15,42,36,.05), 0 18px 36px -20px rgba(15,118,110,.35);
      }
      .dark .gu-home .gu-ops-card { border-color: rgba(255,255,255,.12); }
      .gu-home-stats > div:nth-child(1) { background: linear-gradient(135deg,#fff,#dcf3e6); }
      .gu-home-stats > div:nth-child(2) { background: linear-gradient(135deg,#fff,#e0f0fe); }
      .gu-home-stats > div:nth-child(3) { background: linear-gradient(135deg,#fff,#fef3c7); }
      .dark .gu-home-stats > div { background: #0f231d; }
      .gu-home-features > article { border-top: 5px solid #10b981; }
      .gu-home-features > article:nth-child(2) { border-top-color: #38bdf8; }
      .gu-home-features > article:nth-child(3) { border-top-color: #a78bfa; }
      .gu-home-features > article:nth-child(4) { border-top-color: #f59e0b; }
      .gu-home-features > article:nth-child(5) { border-top-color: #fb7185; }
      .gu-home-features > article:nth-child(6) { border-top-color: #2dd4bf; }
      .gu-home-proof { background: linear-gradient(160deg,#ffffff,#eefaf2) !important; }
      .dark .gu-home-proof { background: linear-gradient(160deg,#10261f,#0c1f19) !important; }
      .gu-home-bar { height: .55rem; border-radius: 9999px; background: #e2eae3; overflow: hidden; }
      .dark .gu-home-bar { background: rgba(255,255,255,.12); }
      .gu-home-bar > span { display: block; height: 100%; border-radius: 9999px; }
      .gu-home-cta {
        background:
          radial-gradient(circle at 92% 0%, rgba(245,158,11,.28), transparent 40%),
          radial-gradient(rgba(255,255,255,.14) 1.6px, transparent 1.7px),
          linear-gradient(135deg, #0b4f3f, #08332b 65%) !important;
        background-size: auto, 24px 24px, auto;
        border: none !important; border-radius: 1.75rem !important;
      }
      .gu-home-cta h2, .gu-home-cta p { color: #ffffff !important; }
      .gu-home-cta h2 span { color: #fcd34d !important; }
      .gu-home-cta .gu-eyebrow { color: #6ee7b7 !important; }
    `}</style>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <span className="gu-eyebrow">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      {children}
    </span>
  );
}

function SectionTitle({
  eyebrow,
  title,
  description,
  center = false,
}: {
  eyebrow: string;
  title: string;
  description: string;
  center?: boolean;
}) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <SectionLabel>{eyebrow}</SectionLabel>

      <h2
        className={`mt-5 text-[1.85rem] font-extrabold leading-[1.2] tracking-[-0.035em] sm:text-3xl lg:text-[2.65rem] ${headingText}`}
      >
        {title}
      </h2>

      <p
        className={`mt-4 text-sm leading-7 sm:text-base sm:leading-8 ${mutedText}`}
      >
        {description}
      </p>
    </div>
  );
}

function LoadingState() {
  return (
    <div
      className={`col-span-full flex min-h-56 items-center justify-center ${cardSurface}`}
    >
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600 dark:text-teal-400" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Memuat konten...
        </p>
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof BookOpen;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div
      className={`col-span-full rounded-2xl px-6 py-16 text-center ${cardSurface}`}
    >
      <div className="gu-icon-chip mx-auto h-14 w-14">
        <Icon className="h-7 w-7" />
      </div>

      <h3 className={`mt-5 text-lg font-bold ${headingText}`}>{title}</h3>

      <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-500 dark:text-slate-400">
        {description}
      </p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export default function HomePage() {
  const { requireLogin } = useGuestGate();
  const loggedIn = useAuthSession();
  const catalogCounts = useCatalogCounts();
  const navigate = useNavigate();

  const [featuredCourses, setFeaturedCourses] = useState<FeaturedCourse[]>([]);
  const [featuredExams, setFeaturedExams] = useState<FeaturedExam[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [coursesError, setCoursesError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [loadingExams, setLoadingExams] = useState(true);

  /**
   * Memeriksa sesi Supabase setiap kali tombol aktivitas belajar diklik.
   * Jika sudah login, pengguna langsung diarahkan.
   * Jika belum login, modal login akan menyimpan tujuan redirect.
   */
  const handleProtectedAction = async (path: string, activity: string) => {
    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error("Gagal memeriksa sesi login:", error);
        requireLogin(activity, path);
        return;
      }

      if (data.session?.user) {
        navigate(path);
        return;
      }

      requireLogin(activity, path);
    } catch (error) {
      console.error("Terjadi kesalahan saat memeriksa login:", error);
      requireLogin(activity, path);
    }
  };

  useEffect(() => {
    let active = true;

    const loadHomepageData = async () => {
      // Coba ulang terbatas: kegagalan transien tidak boleh tampil
      // sebagai "materi kosong".
      for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const [courseResult, examResult] = await Promise.all([
          // 2 kursus terbaru + 1 kursus gratis: pengunjung harus
          // melihat contoh jalur gratisnya, bukan hanya Premium
          // terbaru. Digabung dan didedupe di bawah.
          Promise.all([
            supabase
              .from("courses")
              .select(
                "id, title, description, category, level, instructor, premium, thumbnail",
              )
              .eq("status", "Published")
              .order("created_at", { ascending: false })
              .limit(3),
            supabase
              .from("courses")
              .select(
                "id, title, description, category, level, instructor, premium, thumbnail",
              )
              .eq("status", "Published")
              .eq("premium", false)
              .order("created_at", { ascending: false })
              .limit(1),
          ]).then(([latest, free]) => ({
            error: latest.error ?? free.error,
            data: [
              ...((free.data ?? []) as FeaturedCourse[]),
              ...((latest.data ?? []) as FeaturedCourse[]).filter(
                (course) =>
                  !(free.data ?? []).some((item) => item.id === course.id),
              ),
            ].slice(0, 3),
          })),

          supabase
            .from("exam_packages")
            .select(
              "id, title, description, category, subject, type, level, grade, difficulty, price, duration_minutes, total_questions, premium",
            )
            .eq("status", "Published")
            .order("created_at", { ascending: false })
            .limit(3),
        ]);

        if (!active) return;
        if (courseResult.error && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }

        if (courseResult.error) {
          console.error("Gagal mengambil kursus:", courseResult.error);
          setCoursesError(true);
        } else {
          setCoursesError(false);
          setFeaturedCourses((courseResult.data ?? []) as FeaturedCourse[]);
        }

        if (examResult.error) {
          console.error("Gagal mengambil paket ujian:", examResult.error);
        } else {
          setFeaturedExams((examResult.data ?? []) as FeaturedExam[]);
        }
        break;
      } catch (error) {
        console.error("Gagal memuat data homepage:", error);
        if (attempt === 2 && active) setCoursesError(true);
        if (attempt < 2) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      } finally {
        if (active && attempt === 2) {
          setLoadingCourses(false);
          setLoadingExams(false);
        }
      }
      }
      if (active) {
        setLoadingCourses(false);
        setLoadingExams(false);
      }
    };

    // Tunda pengambilan data sampai browser idle (setelah first paint) agar
    // tidak berebut jaringan/CPU dengan render hero (LCP). Safari tidak
    // mendukung requestIdleCallback — pakai setTimeout sebagai cadangan.
    // (Cek lewat typeof pada hasil cast, bukan operator `in`: lib DOM sudah
    // mendeklarasikan requestIdleCallback sehingga `in` selalu true dan
    // cabang else dipersempit TS menjadi `never`.)
    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout?: number },
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let idleId: number | undefined;
    let fallbackTimer: number | undefined;

    if (typeof idleWindow.requestIdleCallback === "function") {
      idleId = idleWindow.requestIdleCallback(
        () => {
          void loadHomepageData();
        },
        { timeout: 2500 },
      );
    } else {
      fallbackTimer = window.setTimeout(() => {
        void loadHomepageData();
      }, 100);
    }

    if (retryTick > 0) {
      setLoadingCourses(true);
      setCoursesError(false);
      void loadHomepageData();
      return () => { active = false; };
    }
    return () => {
      active = false;
      if (idleId !== undefined) {
        idleWindow.cancelIdleCallback?.(idleId);
      }
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [retryTick]);

  return (
    <div className="gu-home">
      <HomeStyles />

      {/* HERO */}
      <section
        className={`gu-home-hero relative isolate overflow-hidden ${smooth}`}
      >
        <div className="container relative z-10 grid items-center gap-14 pb-16 pt-14 sm:pt-16 lg:grid-cols-[1fr_0.95fr] lg:gap-12 lg:pb-16 lg:pt-20">
          <div className="gu-reveal relative z-10 text-center lg:text-left">
            <SectionLabel>
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              Platform belajar digital
            </SectionLabel>

            <h1
              className={`mt-7 text-[2.65rem] font-black leading-[1.08] tracking-[-0.055em] sm:text-6xl lg:text-[4.25rem] ${headingText}`}
            >
              Materi Lengkap,
              <span className="mt-1 block text-teal-800 dark:text-emerald-300">
                Latihan Terarah,
              </span>
              <span className="block">Hasil Terlihat.</span>
            </h1>

            <p
              className={`mx-auto mt-6 max-w-xl text-[15px] leading-8 sm:text-lg sm:leading-9 lg:mx-0 ${mutedText}`}
            >
              Platform belajar SD, SMP & SMA: materi terstruktur per topik, latihan dan tryout dengan pembahasan, dan laporan perkembangan yang bisa dipantau orang tua.
            </p>

            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-teal-700 px-7 font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 hover:shadow-xl dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <Link to={loggedIn ? "/dashboard" : "/register"}>
                  {loggedIn ? "Lanjut Belajar" : "Mulai Belajar Gratis"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>

              <Button
                size="lg"
                variant="outline"
                className="h-12 rounded-full border-slate-300 bg-white/80 px-7 font-bold text-slate-700 transition-all duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-teal-700 dark:hover:bg-slate-800"
                onClick={() =>
                  document
                    .getElementById("coba-soal-gratis")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                <Play className="mr-2 h-4 w-4 fill-current" />
                Coba 3 Soal Tanpa Daftar
              </Button>
            </div>

            {/* PROMOSI PERSIAPAN TKA — kartu statis ringan (tanpa gambar,
                animasi, atau permintaan jaringan) agar hero tetap cepat
                di HP RAM kecil. Angka dari satu sumber data
                (@/data/premium-comparison) sesuai isi portal TKA
                SD, SMP & SMA yang live; yang gratis hanya 1 latihan
                + tryout ANCHOR per mapel-jenjang, sisanya Premium. */}
            <div className="gu-ops-card mx-auto mt-8 max-w-xl p-5 text-left sm:p-6 lg:mx-0">
              <div className="flex items-start gap-3.5">
                <span className="gu-icon-chip">
                  <Target className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="gu-eyebrow">
                    Persiapan TKA SD, SMP & SMA
                  </p>
                  <h2 className="mt-1 text-lg font-black leading-snug tracking-tight text-slate-950 dark:text-white sm:text-xl">
                    Siap Hadapi TKA? Latihan &amp; Tryout-nya Sudah Ada!
                  </h2>
                </div>
              </div>

              <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                Matematika dan Bahasa Indonesia untuk SD, SMP & SMA,
                ditambah Bahasa Inggris untuk SMA — dalam satu portal
                khusus, lengkap dengan materi per topik sebelum berlatih.
              </p>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-2xl bg-emerald-50/70 px-4 py-3.5 dark:bg-emerald-500/10">
                  <p className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-950 tabular-nums dark:text-white">
                    <Layers3 className="h-4 w-4 shrink-0" />
{TKA_TOTALS.latihan.toLocaleString("id-ID")} set latihan
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Latihan per topik untuk ketiga jenjang.
                  </p>
                </div>
                <div className="rounded-2xl bg-emerald-50/70 px-4 py-3.5 dark:bg-emerald-500/10">
                  <p className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-950 tabular-nums dark:text-white">
                    <ClipboardList className="h-4 w-4 shrink-0" />
{TKA_TOTALS.tryout.toLocaleString("id-ID")} tryout
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Simulasi berbatas waktu untuk ketiga jenjang.
                  </p>
                </div>
              </div>

              <p className="mt-4 flex items-start gap-2 text-[13px] leading-6 text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  <strong className="font-bold text-slate-900 dark:text-white">
                    Gratis dicoba:
                  </strong>{" "}
                  di tiap jenjang, 1 latihan + tryout ANCHOR untuk tiap
                  mapel TKA. Set dan tryout lainnya khusus Premium.
                </span>
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link
                  to={loggedIn ? "/dashboard/tka" : "/register"}
                  className="inline-flex h-11 items-center rounded-full bg-teal-700 px-6 text-sm font-bold text-white transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  {loggedIn ? "Buka Portal TKA" : "Daftar & Coba TKA Gratis"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
                <Link
                  to="/pricing"
                  className="text-sm font-bold text-teal-800 underline decoration-teal-300 decoration-2 underline-offset-4 transition-colors hover:text-teal-600 dark:text-emerald-300 dark:decoration-emerald-700"
                >
                  Lihat Premium
                </Link>
              </div>
            </div>

            <First100PromoPublicBanner className="mx-auto mt-8 max-w-xl lg:mx-0" />

            <div className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-semibold text-slate-600 dark:text-slate-300 lg:justify-start">
              {[
                catalogCounts
                  ? `${catalogCounts.freeCourses} kursus gratis SD, SMP & SMA`
                  : "Kursus gratis SD, SMP & SMA",
                "Coba 3 soal tanpa daftar",
                "TKA: 1 latihan + tryout ANCHOR gratis per mapel",
              ].map((item) => (
                <span key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* HERO VISUAL */}
          <div className="gu-reveal gu-reveal-delay relative mx-auto w-full max-w-[540px]">
            <div className="gu-ops-card gu-home-proof relative overflow-hidden">
                <div className="relative px-6 pb-8 pt-6 sm:px-8 sm:pt-8">

                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="gu-icon-chip">
                        <GraduationCap className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold tracking-wide text-slate-950 dark:text-white">
                          GRADEUP
                        </p>
                        <p className="mt-0.5 text-[9px] font-semibold tracking-[0.17em] text-slate-500 dark:text-slate-400">
                          PLATFORM BELAJAR SD–SMA
                        </p>
                      </div>
                    </div>

                    <span className="hidden text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400 sm:inline-flex">
                      BUKTI NYATA
                    </span>
                  </div>

                  <div className="relative mt-10 max-w-sm">
                    <p className="gu-eyebrow">
                      Isi GradeUp hari ini
                    </p>
                    <h2 className="mt-4 text-[2rem] font-extrabold leading-[1.15] tracking-tight text-slate-950 dark:text-white sm:text-[2.5rem]">
                      {(catalogCounts?.courses ?? 217).toLocaleString("id-ID")} kursus, {(catalogCounts?.exams ?? 1305).toLocaleString("id-ID")} paket ujian.
                    </h2>
                    <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
                      {(catalogCounts?.freeCourses ?? 16).toLocaleString("id-ID")} kursus bisa dibuka gratis, ditambah coba 3 soal
                      tanpa daftar dan latihan TKA gratis di tiap mapel.
                    </p>
                    <div className="mt-6 space-y-4">
                      {[
                        { label: "Matematika — materi & latihan per topik", pct: "86%", color: "#059669" },
                        { label: "Bahasa Indonesia — membaca & menulis", pct: "72%", color: "#0284c7" },
                        { label: "Persiapan TKA — latihan & tryout", pct: "64%", color: "#d97706" },
                      ].map((row) => (
                        <div key={row.label}>
                          <p className="mb-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">{row.label}</p>
                          <div className="gu-home-bar"><span style={{ width: row.pct, background: row.color }} /></div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="relative mt-8 flex items-center gap-2">
                    <span className="h-1.5 w-9 rounded-full bg-emerald-500" />
                    <span className="h-1.5 w-3 rounded-full bg-emerald-200 dark:bg-emerald-900" />
                    <span className="h-1.5 w-3 rounded-full bg-emerald-200 dark:bg-emerald-900" />
                  </div>
                </div>

                <div className="space-y-3 border-t border-emerald-900/[0.06] bg-emerald-50/50 p-4 dark:border-white/10 dark:bg-slate-800/60 sm:p-5">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Ruang belajarmu
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Pilih cara untuk terus berkembang
                      </p>
                    </div>
                    <div className="gu-icon-chip h-9 w-9">
                      <Sparkles className="h-4 w-4" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="gu-ops-card p-4">
                      <div className="gu-icon-chip h-10 w-10">
                        <BookMarked className="h-5 w-5" />
                      </div>
                      <h3 className="mt-4 text-sm font-bold text-slate-900 dark:text-white">
                        Materi Belajar
                      </h3>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                        Pahami materi secara bertahap.
                      </p>
                    </div>

                    <div className="gu-ops-card p-4">
                      <div className="gu-icon-chip h-10 w-10">
                        <Target className="h-5 w-5" />
                      </div>
                      <h3 className="mt-4 text-sm font-bold text-slate-900 dark:text-white">
                        Latihan Ujian
                      </h3>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                        Uji pemahaman dan kemampuanmu.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 gu-ops-card p-4">
                    <div className="gu-icon-chip h-10 w-10 shrink-0">
                      <Award className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        Kenali perkembanganmu
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Jadikan setiap latihan sebagai langkah kemajuan.
                      </p>
                    </div>
                    <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-teal-600 dark:text-emerald-400" />
                  </div>
                </div>
            </div>

            {/* Chip melayang dijangkar di bawah panel agar tidak menutupi
                teks hero/kartu di dalamnya pada lebar laptop. */}
            <div className="gu-ops-card absolute -bottom-9 -left-5 hidden items-center gap-3 px-4 py-3 sm:flex">
              <div className="gu-icon-chip h-9 w-9">
                <Lightbulb className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Belajar cerdas
                </p>
                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                  Satu langkah setiap hari
                </p>
              </div>
            </div>

            <div className="gu-ops-card absolute -bottom-9 -right-3 hidden items-center gap-3 px-4 py-3 sm:flex">
              <div className="gu-icon-chip h-9 w-9">
                <Star className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Terus berkembang
                </p>
                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                  Fokus pada proses belajar
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Statistik katalog: angka live dari useCatalogCounts;
            cadangan memakai angka klaim resmi yang sama dengan FAQ. */}
        <div className="container pb-16 sm:pb-20">
          <div className="gu-home-stats grid gap-4 sm:grid-cols-3 sm:gap-5">
            {[
              {
                icon: BookOpen,
                value: (catalogCounts?.courses ?? 217).toLocaleString("id-ID"),
                label: "Kursus SD, SMP & SMA",
                pill: "Materi terstruktur",
              },
              {
                icon: ClipboardList,
                value: (catalogCounts?.exams ?? 1305).toLocaleString("id-ID"),
                label: "Paket ujian",
                pill: "Latihan & evaluasi",
              },
              {
                icon: Sparkles,
                value: (catalogCounts?.freeCourses ?? 16).toLocaleString("id-ID"),
                label: "Kursus gratis",
                pill: "Akun gratis",
              },
            ].map((stat) => (
              <div key={stat.label} className="gu-ops-card flex items-center gap-4 bg-white p-4 dark:bg-slate-900 sm:p-5">
                <span className="gu-icon-chip h-12 w-12">
                  <stat.icon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="gu-metric-value">{stat.value}</p>
                  <p className="mt-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {stat.label}
                  </p>
                  <span className="mt-1 block text-xs font-semibold text-teal-700 dark:text-emerald-300">{stat.pill}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COBA SOAL GRATIS */}
      <section
        id="coba-soal-gratis"
        className={`gu-home-sec-blue relative isolate scroll-mt-24 overflow-hidden ${smooth}`}
      >
        <div className="container py-14 sm:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <SectionLabel>Coba Soal Gratis</SectionLabel>
            <h2 className="mt-3 text-[2rem] font-extrabold leading-[1.15] tracking-tight text-slate-900 dark:text-white sm:text-[2.5rem]">
              Rasakan dulu, baru daftar
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">
              Pilih jenjang, jawab 3 soal, dan lihat pembahasannya langsung.
            </p>
          </div>
          <div className="mt-8">
            <Suspense fallback={null}>
              <TryFreeQuiz />
            </Suspense>
          </div>
        </div>
      </section>

      {/* VALUE STRIP */}
      <section
        className={`relative isolate overflow-hidden page-bg-fresh ${smooth}`}
      >

        <div className="container grid gap-4 py-10 sm:grid-cols-3 sm:gap-5">
          {[
            {
              icon: BookOpen,
              title: "Materi Terstruktur",
              description: "Belajar sesuai kebutuhan",
              color: "",
            },
            {
              icon: ClipboardList,
              title: "Latihan dan Ujian",
              description: "Asah pemahaman secara aktif",
              color: "",
            },
            {
              icon: ChartNoAxesCombined,
              title: "Evaluasi Belajar",
              description: "Kenali perkembangan diri",
              color: "",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="gu-ops-card flex items-center gap-4 p-5"
            >
              <div className="gu-icon-chip h-12 w-12">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section
        className={`gu-home-sec-cream relative isolate overflow-hidden ${smooth}`}
      >

        <div className="container py-20 sm:py-28">
          <div className="grid items-end gap-7 lg:grid-cols-[1fr_auto]">
            <SectionTitle
              eyebrow="Kenapa GradeUp?"
              title="Bukan hanya belajar. Bangun kemampuan."
              description="GradeUp menggabungkan materi pembelajaran, latihan, dan evaluasi agar perjalanan belajarmu menjadi lebih terarah."
            />

            <Button
              asChild
              variant="outline"
              className="w-fit rounded-full border-slate-300 font-semibold text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800"
            >
              <Link to="/features">
                Jelajahi Fitur
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="gu-home-features mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => (
              <article
                key={feature.title}
                className={`group relative overflow-hidden p-7 transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${cardSurface}`}
              >
                <span className="absolute right-6 top-5 text-5xl font-black tracking-tighter text-slate-100 transition-colors duration-300 group-hover:text-emerald-50 dark:text-slate-800 dark:group-hover:text-emerald-950/50">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <div className="gu-icon-chip relative h-14 w-14">
                  <feature.icon className="h-6 w-6" />
                </div>

                <h3
                  className={`relative mt-7 text-lg font-bold ${headingText}`}
                >
                  {feature.title}
                </h3>

                <p className={`mt-3 text-sm leading-7 ${mutedText}`}>
                  {feature.description}
                </p>

                <div className="mt-6 h-1 w-10 rounded-full bg-emerald-200 transition-all duration-300 group-hover:w-16 group-hover:bg-emerald-500 dark:bg-emerald-900" />
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CUPLIKAN DASHBOARD SISWA */}
      <Suspense fallback={null}>
        <DashboardPreview />
      </Suspense>

      {/* COURSES */}
      <section
        className={`relative isolate overflow-hidden page-bg-fresh py-20 sm:py-28 ${smooth}`}
      >

        <div className="container">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <SectionTitle
              eyebrow="Materi Pembelajaran"
              title="Temukan materi. Mulai berkembang."
              description="Jelajahi materi pembelajaran yang tersedia dan pilih yang sesuai dengan kebutuhan belajarmu."
            />

            <Button
              asChild
              variant="outline"
              className="w-fit shrink-0 rounded-full border-slate-300 bg-white font-semibold text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800"
            >
              <Link to="/courses">
                Semua Materi
                <MoveUpRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {loadingCourses ? (
              <LoadingState />
            ) : coursesError ? (
              <EmptyState
                icon={BookOpen}
                title="Materi gagal dimuat"
                description="Koneksi ke server sedang bermasalah. Coba lagi sebentar lagi, atau lihat semua materi di katalog."
                action={
                  <Button variant="outline" onClick={() => setRetryTick((v) => v + 1)}>
                    Coba lagi
                  </Button>
                }
              />
            ) : featuredCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Materi segera tersedia"
                description="Materi pembelajaran baru akan ditampilkan di sini setelah dipublikasikan."
              />
            ) : (
              featuredCourses.map((course) => {
                const thumbnail = course.thumbnail?.trim() ?? "";
                const isImage = /^https?:\/\//i.test(thumbnail);

                return (
                  <article
                    key={course.id}
                    className={`group overflow-hidden transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${cardSurface}`}
                  >
                    <div className="relative aspect-[16/10] overflow-hidden">
                      {isImage ? (
                        <img
                          // Kartu beranda: turunan WebP 640 + srcset,
                          // fallback onError ke JPG asli.
                          src={courseThumbnailWebp(thumbnail, 640) ?? thumbnail}
                          srcSet={courseThumbnailSrcSet(thumbnail)}
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
                          alt={course.title}
                          loading="lazy"
                          decoding="async"
                          onError={(event) => {
                            fallbackToOriginalThumbnail(event, thumbnail);
                          }}
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <div className="gu-icon-chip h-20 w-20">
                            <BookOpen className="h-9 w-9" />
                          </div>
                        </div>
                      )}

                      <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                        <span className="rounded-full border border-white/70 bg-white/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-teal-800 shadow-sm dark:border-slate-700 dark:bg-slate-900/95 dark:text-emerald-200">
                          {course.category}
                        </span>
                      </div>

                      {course.premium ? (
                        <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-teal-700 px-3 py-1.5 text-[10px] font-extrabold text-white shadow-sm">
                          <Star className="h-3 w-3 fill-current" />
                          PREMIUM
                        </span>
                      ) : (
                        <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[10px] font-extrabold text-white shadow-sm">
                          GRATIS
                        </span>
                      )}

                      <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full border border-white/70 bg-white/95 px-3 py-2 text-[11px] font-bold text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200">
                        <Layers3 className="h-3.5 w-3.5 text-teal-600 dark:text-emerald-400" />
                        {course.level || "Semua Tingkat"}
                      </div>
                    </div>

                    <div className="p-6">
                      <h3
                        className={`line-clamp-2 min-h-[3.5rem] text-lg font-bold leading-snug ${headingText}`}
                      >
                        {course.title}
                      </h3>

                      <p
                        className={`mt-3 line-clamp-2 min-h-12 text-sm leading-6 ${mutedText}`}
                      >
                        {hasDescription(course.description)
                          ? course.description
                          : "Pelajari materi ini dan tingkatkan pemahamanmu bersama GradeUp."}
                      </p>

                      <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Pengajar
                          </p>
                          <p className="mt-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {course.instructor || "GradeUp"}
                          </p>
                        </div>

                        <Button
                          size="sm"
                          className="shrink-0 rounded-full bg-teal-700 font-bold text-white transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                          onClick={() =>
                            handleProtectedAction(
                              `/dashboard/courses/${course.id}`,
                              `mempelajari materi "${course.title}"`,
                            )
                          }
                        >
                          Pelajari
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* EXAMS */}
      <section
        className={`gu-home-sec-peach relative isolate overflow-hidden ${smooth}`}
      >

        <div className="container py-20 sm:py-28">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <SectionTitle
              eyebrow="Latihan dan Evaluasi"
              title="Persiapkan dirimu dengan latihan."
              description="Pilih paket ujian yang tersedia untuk menguji pemahaman dan melatih kesiapanmu."
            />

            <Button
              asChild
              variant="outline"
              className="w-fit shrink-0 rounded-full border-slate-300 font-semibold text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800"
            >
              <Link to="/exams">
                Semua Paket Ujian
                <MoveUpRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {loadingExams ? (
              <LoadingState />
            ) : featuredExams.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="Paket ujian segera tersedia"
                description="Paket ujian terbaru akan ditampilkan di sini setelah dipublikasikan."
              />
            ) : (
              featuredExams.map((exam) => (
                <article
                  key={exam.id}
                  className={`group flex flex-col overflow-hidden transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${cardSurface}`}
                >
                  <div className="relative bg-emerald-50/70 px-6 pb-7 pt-6 dark:bg-emerald-500/10">

                    <div className="relative flex items-start justify-between gap-3">
                      <div className="gu-icon-chip h-12 w-12 bg-white dark:bg-slate-900">
                        <ClipboardList className="h-6 w-6" />
                      </div>

                      <span className="gu-period-pill px-3 py-1.5 text-xs">
                        {exam.premium
                          ? "Premium"
                          : Number(exam.price ?? 0) <= 0
                            ? "GRATIS"
                            : formatPrice(Number(exam.price))}
                      </span>
                    </div>

                    <div className="relative mt-6">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-emerald-300">
                        Paket evaluasi
                      </p>
                      <h3 className="mt-2 line-clamp-2 min-h-[3.5rem] text-xl font-bold leading-snug text-slate-950 dark:text-white">
                        {exam.title}
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex flex-wrap gap-2">
                      {exam.type && (
                        <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-teal-800 dark:bg-emerald-950 dark:text-emerald-200">
                          {exam.type}
                        </span>
                      )}

                      {exam.level && (
                        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {exam.level}
                          {exam.grade ? ` Kelas ${exam.grade}` : ""}
                        </span>
                      )}

                      {exam.difficulty && (
                        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {exam.difficulty}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-4 line-clamp-2 min-h-12 text-sm leading-6 ${mutedText}`}
                    >
                      {hasDescription(exam.description)
                        ? exam.description
                        : "Latih kemampuan dan uji pemahamanmu melalui paket ujian GradeUp."}
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-100 py-4 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Clock3 className="h-4 w-4 shrink-0 text-teal-600 dark:text-emerald-400" />
                        <div>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500">
                            Durasi
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {exam.duration_minutes && exam.duration_minutes > 0
                              ? `${exam.duration_minutes} menit`
                              : "Fleksibel"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <ClipboardList className="h-4 w-4 shrink-0 text-teal-600 dark:text-emerald-400" />
                        <div>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500">
                            Jumlah soal
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {Number(exam.total_questions ?? 0) > 0
                              ? `${exam.total_questions} soal`
                              : "Lihat detail"}
                          </p>
                        </div>
                      </div>
                    </div>

                    {exam.subject && (
                      <p className="mt-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <GraduationCap className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
                        {exam.subject}
                      </p>
                    )}

                    {exam.premium && (
                      <p className="mt-3 flex items-center gap-2 text-xs font-bold text-teal-700 dark:text-emerald-300">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        Paket Premium
                      </p>
                    )}

                    <Button
                      className="mt-6 w-full rounded-full bg-teal-700 font-bold text-white transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                      onClick={() =>
                        handleProtectedAction(
                          `/dashboard/exams/${exam.id}`,
                          `mengerjakan paket "${exam.title}"`,
                        )
                      }
                    >
                      Mulai Ujian
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {/* BUKU LATIHAN DIGITAL */}
      <Suspense fallback={null}>
        <DigitalWorkbooks />
      </Suspense>

      {/* PREMIUM */}
      <section
        className={`relative isolate overflow-hidden page-bg-fresh py-20 sm:py-28 ${smooth}`}
      >

        <div className="container">
          <div className="mx-auto max-w-3xl text-center">
            <SectionLabel>GradeUp Premium</SectionLabel>

            <h2 className="mt-5 text-[1.9rem] font-black leading-[1.2] tracking-[-0.04em] text-slate-950 dark:text-white sm:text-4xl lg:text-5xl">
              Lebih banyak kesempatan untuk
              <span className="text-teal-700 dark:text-emerald-300"> berkembang.</span>
            </h2>

            <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base sm:leading-8">
              Temukan pilihan paket Premium yang sesuai dengan kebutuhan
              belajarmu dan nikmati akses sesuai ketentuan masing-masing paket.
            </p>
          </div>

          <div className="gu-ops-card relative mt-12 p-3 sm:p-6 lg:p-8">
            <div className="relative">
              <Suspense
                fallback={
                  <div className="flex min-h-[420px] items-center justify-center">
                    <Loader2 className="h-7 w-7 animate-spin text-teal-600 dark:text-teal-400" />
                  </div>
                }
              >
                <PricingCards />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section
        className={`gu-home-sec-lilac relative isolate overflow-hidden ${smooth}`}
      >

        <div className="container py-20 sm:py-28">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <SectionTitle
                eyebrow="Pusat Bantuan"
                title="Punya pertanyaan tentang GradeUp?"
                description="Kami merangkum beberapa pertanyaan yang sering diajukan agar kamu lebih mudah memahami platform ini."
              />

              <div className="mt-7">
                <Button
                  asChild
                  variant="outline"
                  className="rounded-full border-slate-300 font-semibold text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800"
                >
                  <Link to="/faq">
                    Kunjungi Pusat Bantuan
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>

            <div
              className={`p-5 sm:p-8 ${cardSurface}`}
            >
              <Suspense
                fallback={
                  <div className="flex min-h-56 items-center justify-center">
                    <Loader2 className="h-7 w-7 animate-spin text-teal-600 dark:text-teal-400" />
                  </div>
                }
              >
                <FaqAccordion
                  items={faqs.filter((faq) =>
                    ["f-1", "f-3", "f-12", "f-7", "f-4"].includes(faq.id),
                  )}
                />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section
        className={`relative isolate overflow-hidden page-bg-fresh pb-12 sm:pb-16 ${smooth}`}
      >

        <div className="container">
          <div className="gu-ops-hero gu-home-cta relative overflow-hidden px-6 py-10 text-center sm:px-10 sm:py-12">

            <span className="gu-eyebrow justify-center">
              <Sparkles className="h-4 w-4" />
              Mulai perjalananmu bersama GradeUp
            </span>

            <h2 className="mx-auto mt-7 max-w-3xl text-[1.9rem] font-black leading-[1.2] tracking-[-0.04em] text-slate-950 dark:text-white sm:text-4xl lg:text-5xl">
              Langkah besar dimulai dari
              <span className="text-teal-700 dark:text-emerald-300"> belajar hari ini.</span>
            </h2>

            <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base sm:leading-8">
              {loggedIn
                ? "Kamu sudah masuk. Lanjutkan materi, latihan, dan ujianmu dari dashboard."
                : "Buat akun GradeUp secara gratis, temukan materi pembelajaran, dan mulai persiapkan dirimu menghadapi berbagai ujian."}
            </p>

            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-teal-700 px-7 font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <Link to={loggedIn ? "/dashboard" : "/register"}>
                  {loggedIn ? "Lanjut Belajar" : "Daftar Gratis Sekarang"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>

              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-full border-slate-300 bg-white px-7 font-bold text-slate-700 transition-all duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <Link to="/about">Kenali GradeUp</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
