
import { Suspense, useEffect, useState } from "react";
import { lazyWithReload } from "@/lib/chunk-reload";
import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";

import { supabase } from "@/lib/supabase";
import { LogoMark } from "@/components/shared/logo";
import { pesanErrorSiswa } from "@/lib/pesan-error";

// Layouts — PublicLayout tetap eager karena dipakai beranda; layout lain lazy.
import { PublicLayout } from "@/layouts/public-layout";
const AuthLayout = lazyWithReload(() =>
  import("@/layouts/auth-layout").then((m) => ({ default: m.AuthLayout })),
);
const StudentLayout = lazyWithReload(() =>
  import("@/layouts/student-layout").then((m) => ({
    default: m.StudentLayout,
  })),
);
const AdminLayout = lazyWithReload(() =>
  import("@/layouts/admin-layout").then((m) => ({ default: m.AdminLayout })),
);

// Halaman Publik — beranda tetap eager agar LCP tidak tertunda chunk tambahan.
import HomePage from "@/pages/public/home-page";
const AboutPage = lazyWithReload(() => import("@/pages/public/about-page"));
const FeaturesPage = lazyWithReload(() => import("@/pages/public/features-page"));
const PublicCoursesPage = lazyWithReload(
  () => import("@/pages/public/public-courses-page"),
);
const PublicExamsPage = lazyWithReload(
  () => import("@/pages/public/public-exams-page"),
);
const PricingPage = lazyWithReload(() => import("@/pages/public/pricing-page"));
const BooksPage = lazyWithReload(() => import("@/pages/public/books-page"));
const FaqPage = lazyWithReload(() => import("@/pages/public/faq-page"));
const ContactPage = lazyWithReload(() => import("@/pages/public/contact-page"));
const TermsPage = lazyWithReload(() =>
  import("@/pages/public/legal-pages").then((m) => ({ default: m.TermsPage })),
);
const RefundPage = lazyWithReload(() =>
  import("@/pages/public/legal-pages").then((m) => ({ default: m.RefundPage })),
);
const ParentReportPage = lazyWithReload(
  () => import("@/pages/public/parent-report-page"),
);
const UnsubscribeLearningReminderPage = lazyWithReload(
  () => import("@/pages/public/unsubscribe-learning-reminder-page"),
);
const CertificateVerifyPage = lazyWithReload(
  () => import("@/pages/public/certificate-verify-page"),
);

// Halaman Auth
const LoginPage = lazyWithReload(() => import("@/pages/auth/login-page"));
const RegisterPage = lazyWithReload(() => import("@/pages/auth/register-page"));
const ForgotPasswordPage = lazyWithReload(
  () => import("@/pages/auth/forgot-password-page"),
);
const ResetPasswordPage = lazyWithReload(
  () => import("@/pages/auth/reset-password-page"),
);
const VerifyEmailPage = lazyWithReload(() => import("@/pages/auth/verify-email-page"));

// Halaman Student
const StudentOverviewPage = lazyWithReload(
  () => import("@/pages/student/overview-page"),
);
const StudentCoursesPage = lazyWithReload(
  () => import("@/pages/student/courses-page"),
);
const StudentCollectionsPage = lazyWithReload(
  () => import("@/pages/student/collections-page"),
);
const CourseDetailPage = lazyWithReload(
  () => import("@/pages/student/course-detail-page"),
);
const LessonLearningPage = lazyWithReload(
  () => import("@/pages/student/lesson-learning-page"),
);
const StudentExamsPage = lazyWithReload(() => import("@/pages/student/exams-page"));
const ExamDetailPage = lazyWithReload(() => import("@/pages/student/exam-detail-page"));
const ExamAttemptPage = lazyWithReload(
  () => import("@/pages/student/exam-attempt-page"),
);
const TkaQuizPage = lazyWithReload(
  () => import("@/pages/student/tka-quiz-page"),
);
const StudentLearningSchedulePage = lazyWithReload(
  () => import("@/pages/student/learning-schedule-page"),
);
const ResultsPage = lazyWithReload(() => import("@/pages/student/results-page"));
const ResultDetailPage = lazyWithReload(
  () => import("@/pages/student/result-detail-page"),
);
const RetryWrongPage = lazyWithReload(
  () => import("@/pages/student/retry-wrong-page"),
);
const GuidePage = lazyWithReload(() => import("@/pages/student/guide-page"));
const AchievementsPage = lazyWithReload(
  () => import("@/pages/student/achievements-page"),
);
const StatisticsPage = lazyWithReload(() => import("@/pages/student/statistics-page"));
const ActivityPage = lazyWithReload(() => import("@/pages/student/activity-page"));
const LeaderboardPage = lazyWithReload(
  () => import("@/pages/student/leaderboard-page"),
);
const CertificatesPage = lazyWithReload(
  () => import("@/pages/student/certificates-page"),
);
const StudentSettingsPage = lazyWithReload(
  () => import("@/pages/student/settings-page"),
);

// GradeUp Games
const StudentGamesPage = lazyWithReload(() => import("@/pages/student/games-page"));
const CariKataPage = lazyWithReload(
  () => import("@/pages/student/games/cari-kata-page"),
);
const DetektifSainsPage = lazyWithReload(
  () => import("@/pages/student/games/detektif-sains-page"),
);
const GradeUpAdventurePage = lazyWithReload(
  () => import("@/pages/student/games/gradeup-adventure-page"),
);
const MatematikaKilatPage = lazyWithReload(
  () => import("@/pages/student/games/matematika-kilat-page"),
);
const TekaTekiSilangPage = lazyWithReload(
  () => import("@/pages/student/games/teka-teki-silang-page"),
);

// Persiapan TKA — satu portal, pemilih jenjang SD/SMP/SMA di dalam.
const TkaPortalPage = lazyWithReload(
  () => import("@/pages/student/tka/tka-portal-page"),
);
const TkaMateriPage = lazyWithReload(
  () => import("@/pages/student/tka/tka-materi-page"),
);
const TkaLatihanPage = lazyWithReload(
  () => import("@/pages/student/tka/tka-latihan-page"),
);
const TkaTryoutListPage = lazyWithReload(
  () => import("@/pages/student/tka/tka-tryout-list-page"),
);
const TkaTryoutDetailPage = lazyWithReload(
  () => import("@/pages/student/tka/tka-tryout-detail-page"),
);

/**
 * Redirect rute TKA lama (tanpa jenjang, era SD saja) ke rute
 * baru berjenjang SD:
 * - tka/:mapel -> tka/sd/:mapel
 * - tka/materi/:mapel/:topik -> tka/sd/:mapel/materi/:topik
 * - tka/latihan/:mapel/:topik[/:level] -> tka/sd/:mapel/latihan/...
 * - tka/tryout/:mapel[/:tryout] -> tka/sd/:mapel/tryout[/...]
 */
function TkaRedirectLama({ kind }: { kind: "portal" | "materi" | "latihan" | "tryout" }) {
  const params = useParams();
  const mapel = params.mapel ?? "matematika";
  if (kind === "portal") {
    return <Navigate to={`/dashboard/tka/sd/${mapel}`} replace />;
  }
  if (kind === "materi") {
    return (
      <Navigate
        to={`/dashboard/tka/sd/${mapel}/materi/${params.topik ?? ""}`}
        replace
      />
    );
  }
  if (kind === "latihan") {
    const level = params.level ? `/${params.level}` : "";
    return (
      <Navigate
        to={`/dashboard/tka/sd/${mapel}/latihan/${params.topik ?? ""}${level}`}
        replace
      />
    );
  }
  const tryout = params.tryout ? `/${params.tryout}` : "";
  return (
    <Navigate to={`/dashboard/tka/sd/${mapel}/tryout${tryout}`} replace />
  );
}

// Halaman Admin
const AdminOverviewPage = lazyWithReload(() => import("@/pages/admin/overview-page"));
const AdminUsersPage = lazyWithReload(() => import("@/pages/admin/users-page"));
const AdminCoursesPage = lazyWithReload(() => import("@/pages/admin/courses-page"));
const AdminCategoriesPage = lazyWithReload(
  () => import("@/pages/admin/categories-page"),
);
const AdminExamsPage = lazyWithReload(() => import("@/pages/admin/exams-page"));
const AdminQuestionsPage = lazyWithReload(() => import("@/pages/admin/questions-page"));
const AdminTransactionsPage = lazyWithReload(
  () => import("@/pages/admin/transactions-page"),
);
const AdminPremiumPlansPage = lazyWithReload(
  () => import("@/pages/admin/premium-plans-page"),
);
const AdminPromoManagementPage = lazyWithReload(
  () => import("@/pages/admin/promo-management-page"),
);
const AdminReportsPage = lazyWithReload(() => import("@/pages/admin/reports-page"));
const AdminGamificationPage = lazyWithReload(
  () => import("@/pages/admin/gamification-page"),
);
const AdminReferralPage = lazyWithReload(
  () => import("@/pages/admin/referral-page"),
);
const AdminAnnouncementsPage = lazyWithReload(
  () => import("@/pages/admin/announcements-page"),
);
const AdminSettingsPage = lazyWithReload(() => import("@/pages/admin/settings-page"));
const ChatManagementPage = lazyWithReload(
  () => import("@/pages/admin/chat-management-page"),
);

// 404
const NotFoundPage = lazyWithReload(() => import("@/pages/not-found-page"));

type AccessState =
  | { status: "loading" }
  | { status: "allowed"; role: string }
  | { status: "unauthenticated" }
  | { status: "error"; message: string };

// Proteksi halaman berdasarkan sesi Supabase dan role profil.
function ProtectedRoute({
  allowedRole,
}: {
  allowedRole: "admin" | "student";
}) {
  const location = useLocation();

  const [access, setAccess] = useState<AccessState>({
    status: "loading",
  });

  useEffect(() => {
    let active = true;
    let requestId = 0;

    async function checkAccess(session: {
      user: { id: string };
    } | null) {
      const currentRequest = ++requestId;

      if (!session?.user) {
        if (active && currentRequest === requestId) {
          setAccess({ status: "unauthenticated" });
        }
        return;
      }

      try {
        const { data: profile, error } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .maybeSingle();

        if (error) throw error;

        if (!profile) {
          throw new Error("Profil pengguna tidak ditemukan.");
        }

        const role = String(profile.role || "student").toLowerCase();

        if (active && currentRequest === requestId) {
          setAccess({
            status: "allowed",
            role,
          });
        }
      } catch (error: unknown) {
        if (active && currentRequest === requestId) {
          setAccess({
            status: "error",
            message:
              pesanErrorSiswa(error, "Gagal memeriksa hak akses akun."),
          });
        }
      }
    }

    // Dengarkan perubahan sesi login dan logout.
    // INITIAL_SESSION diabaikan: sesi awal sudah diperiksa lewat
    // getSession() di bawah, jadi query role tidak jalan dua kali.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") return;
      void checkAccess(session);
    });

    // Periksa sesi yang sudah tersimpan.
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;

      if (error) {
        setAccess({
          status: "error",
          message: pesanErrorSiswa(
            error,
            "Gagal memeriksa akunmu. Periksa koneksimu, lalu muat ulang halaman."
          ),
        });
        return;
      }

      void checkAccess(data.session);
    });

    return () => {
      active = false;
      requestId++;
      subscription.unsubscribe();
    };
  }, []);

  if (access.status === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <LogoMark className="h-16 w-16 rounded-2xl" />
        <p className="text-sm text-muted-foreground">
          Memeriksa sesi akun GradeUp...
        </p>
      </div>
    );
  }

  if (access.status === "unauthenticated") {
    const redirectPath =
      location.pathname + location.search;

    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(redirectPath)}`}
        replace
      />
    );
  }

  if (access.status === "error") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <h2 className="text-xl font-bold">
          Gagal Memeriksa Akun
        </h2>

        <p className="max-w-md text-sm text-muted-foreground">
          {access.message}
        </p>

        <Link
          to="/login"
          className="font-semibold text-primary hover:underline"
        >
          Kembali ke Login
        </Link>
      </div>
    );
  }

  if (allowedRole === "student" && access.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  if (allowedRole === "admin" && access.role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

// Fallback ringan saat chunk halaman lazy sedang dimuat — tanpa dependensi berat.
function RouteLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3">
      <LogoMark className="h-16 w-16 rounded-2xl" />
      <p className="text-sm text-muted-foreground">Memuat halaman...</p>
    </div>
  );
}


// Judul + meta description + canonical per halaman publik (SEO SPA ringan).
// Halaman privat (dashboard/admin/auth/laporan) diberi noindex.
const PAGE_META: Record<string, { title: string; description: string }> = {
  "/": {
    title: "GradeUp — Materi, Latihan Soal & Try Out SD, SMP, SMA",
    description:
      "GradeUp adalah platform belajar online untuk siswa SD, SMP, dan SMA: materi terstruktur, latihan soal, paket ujian dan try out, pembahasan, serta pantauan progres belajar. Daftar gratis dan coba soal gratis di gradeup.web.id.",
  },
  "/courses": {
    title: "Katalog Materi Belajar SD, SMP, SMA — GradeUp",
    description:
      "Jelajahi katalog materi belajar GradeUp untuk siswa SD, SMP, dan SMA. Materi terstruktur per jenjang dan kelas, belajar bertahap sesuai kebutuhanmu.",
  },
  "/exams": {
    title: "Paket Ujian, Latihan Soal & Try Out — GradeUp",
    description:
      "Latihan soal, paket ujian, dan try out online untuk siswa SD, SMP, dan SMA di GradeUp, lengkap dengan evaluasi hasil dan pembahasan soal.",
  },
  "/features": {
    title: "Fitur GradeUp — Materi, Latihan Soal, dan Evaluasi Progres",
    description:
      "Fitur GradeUp: materi terstruktur, latihan dan simulasi ujian, target belajar mingguan, streak, XP dan badge, serta evaluasi progres belajar siswa.",
  },
  "/buku": {
    title: "Buku Latihan Digital — Workbook SD & SMP GradeUp Studio",
    description:
      "Etalase lengkap Buku Latihan Digital GradeUp Studio: workbook Matematika, Bahasa Indonesia, Bahasa Inggris, IPAS, dan IPA untuk SD dan SMP yang bisa dicetak di rumah, termasuk persiapan TKA dan buku gratis. Buku berbayar yang kartunya bertanda Bonus Premium mendapat bonus Premium GradeUp 1 bulan.",
  },
  "/pricing": {
    title: "Harga GradeUp — Mulai Gratis, Premium Terjangkau",
    description:
      "Lihat pilihan paket GradeUp mulai dari gratis. Bandingkan fitur akun Gratis dan Premium untuk belajar materi dan latihan soal SD, SMP, dan SMA.",
  },
  "/faq": {
    title: "Tanya Jawab (FAQ) — GradeUp",
    description:
      "Pertanyaan yang sering diajukan tentang GradeUp: jenjang yang tersedia, cara belajar dan latihan soal, akun gratis, pembayaran, dan bantuan.",
  },
  "/about": {
    title: "Tentang GradeUp — Platform Belajar Digital Indonesia",
    description:
      "GradeUp adalah platform belajar digital untuk siswa SD, SMP, dan SMA dengan materi terstruktur, latihan soal, try out, dan evaluasi progres belajar.",
  },
  "/contact": {
    title: "Hubungi GradeUp — Kontak Resmi",
    description:
      "Hubungi tim GradeUp untuk pertanyaan seputar materi, latihan soal, akun, dan pembayaran melalui kontak resmi yang tercantum di halaman ini.",
  },
  "/syarat-ketentuan": {
    title: "Syarat & Ketentuan — GradeUp",
    description:
      "Syarat dan ketentuan penggunaan platform belajar GradeUp, termasuk akun, layanan Premium, dan pembayaran.",
  },
  "/kebijakan-refund": {
    title: "Kebijakan Refund — GradeUp",
    description:
      "Kebijakan pengembalian dana (refund) GradeUp untuk pembayaran Premium, syarat pengajuan, dan cara menghubunginya.",
  },
};

function setMetaTag(selector: string, attr: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    const match = selector.match(/\[(\w+)="([^"]+)"\]/);
    if (match) el.setAttribute(match[1], match[2]);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

function PageMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    const meta = PAGE_META[pathname];
    const isPrivate =
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/admin") ||
      pathname.startsWith("/laporan/") ||
      pathname.startsWith("/berhenti-pengingat/") ||
      pathname.startsWith("/verifikasi-sertifikat/") ||
      ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"].includes(pathname);
    if (meta) {
      document.title = meta.title;
      setMetaTag('meta[name="description"]', "content", meta.description);
      setMetaTag('meta[property="og:title"]', "content", meta.title);
      setMetaTag('meta[property="og:description"]', "content", meta.description);
      setMetaTag('meta[name="twitter:title"]', "content", meta.title);
      setMetaTag('meta[name="twitter:description"]', "content", meta.description);
      const url = `https://gradeup.web.id${pathname === "/" ? "/" : pathname}`;
      setMetaTag('meta[property="og:url"]', "content", url);
      let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.setAttribute("rel", "canonical");
        document.head.appendChild(canonical);
      }
      canonical.setAttribute("href", url);
    } else if (!isPrivate) {
      // Alamat tidak dikenal (halaman 404 di dalam aplikasi).
      document.title = "Halaman tidak ditemukan — GradeUp";
    } else {
      document.title = "GradeUp — Materi, Latihan Soal & Try Out SD, SMP, SMA";
    }
    // Hanya halaman publik yang dikenal (ada di PAGE_META) yang boleh
    // diindeks; halaman privat dan alamat tidak dikenal noindex.
    setMetaTag('meta[name="robots"]', "content", meta ? "index, follow" : "noindex, nofollow");
  }, [pathname]);
  return null;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <PageMeta />
      <Routes>
        {/* Route Publik */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/courses" element={<PublicCoursesPage />} />
          <Route path="/exams" element={<PublicExamsPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/buku" element={<BooksPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/syarat-ketentuan" element={<TermsPage />} />
          <Route path="/kebijakan-refund" element={<RefundPage />} />
        </Route>

        {/* Laporan orang tua: publik lewat token, tanpa login/menu */}
        <Route path="/laporan/:token" element={<ParentReportPage />} />

        {/* Berhenti pengingat belajar: publik lewat token email */}
        {/* Verifikasi sertifikat: publik lewat QR di sertifikat */}
        <Route
          path="/verifikasi-sertifikat/:nomor"
          element={<CertificateVerifyPage />}
        />

        <Route
          path="/berhenti-pengingat/:token"
          element={<UnsubscribeLearningReminderPage />}
        />

        {/* Route Auth */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Route>

        {/* Route Student */}
        <Route element={<ProtectedRoute allowedRole="student" />}>
          <Route
            path="/dashboard/exams/:examId/attempt"
            element={<ExamAttemptPage />}
          />

          <Route path="/dashboard" element={<StudentLayout />}>
            <Route index element={<StudentOverviewPage />} />

            {/* Materi Belajar */}
            <Route path="courses" element={<StudentCoursesPage />} />
            <Route path="collections" element={<StudentCollectionsPage />} />
            <Route path="courses/:courseId" element={<CourseDetailPage />} />
            <Route
              path="courses/:courseId/learn/:lessonId"
              element={<LessonLearningPage />}
            />

            {/* GradeUp Games */}
            <Route path="games" element={<StudentGamesPage />} />
            <Route
              path="games/cari-kata"
              element={<CariKataPage />}
            />
            <Route
              path="games/detektif-sains"
              element={<DetektifSainsPage />}
            />
            <Route
    path="games/gradeup-adventure"
    element={<GradeUpAdventurePage />}
  />
            <Route
              path="games/matematika-kilat"
              element={<MatematikaKilatPage />}
            />
            <Route
              path="games/teka-teki-silang"
              element={<TekaTekiSilangPage />}
            />

            {/* Persiapan TKA — satu menu & portal sendiri, bukan filter
                ujian. Navigasi: pilih jenjang (SD/SMP/SMA), lalu mata
                pelajaran, lalu topik, lalu level latihan.
                Rute lama tanpa jenjang di-redirect ke jenjang SD. */}
            <Route path="tka" element={<TkaPortalPage />} />
            <Route path="tka/:jenjang" element={<TkaPortalPage />} />
            <Route path="tka/:jenjang/:mapel" element={<TkaPortalPage />} />
            <Route
              path="tka/:jenjang/:mapel/materi/:topik"
              element={<TkaMateriPage />}
            />
            <Route
              path="tka/:jenjang/:mapel/latihan/:topik"
              element={<TkaLatihanPage />}
            />
            <Route
              path="tka/:jenjang/:mapel/latihan/:topik/:level"
              element={<TkaLatihanPage />}
            />
            <Route
              path="tka/:jenjang/:mapel/tryout"
              element={<TkaTryoutListPage />}
            />
            <Route
              path="tka/:jenjang/:mapel/tryout/:tryout"
              element={<TkaTryoutDetailPage />}
            />
            {/* Redirect lama (SD): segmen statis menang atas :jenjang. */}
            <Route
              path="tka/matematika"
              element={<Navigate to="/dashboard/tka/sd/matematika" replace />}
            />
            <Route
              path="tka/bahasa-indonesia"
              element={
                <Navigate to="/dashboard/tka/sd/bahasa-indonesia" replace />
              }
            />
            <Route
              path="tka/materi/:mapel/:topik"
              element={<TkaRedirectLama kind="materi" />}
            />
            <Route
              path="tka/latihan/:mapel/:topik"
              element={<TkaRedirectLama kind="latihan" />}
            />
            <Route
              path="tka/latihan/:mapel/:topik/:level"
              element={<TkaRedirectLama kind="latihan" />}
            />
            <Route
              path="tka/tryout/:mapel"
              element={<TkaRedirectLama kind="tryout" />}
            />
            <Route
              path="tka/tryout/:mapel/:tryout"
              element={<TkaRedirectLama kind="tryout" />}
            />

            {/* Paket Ujian */}
            <Route path="exams" element={<StudentExamsPage />} />
            <Route path="exams/:examId" element={<ExamDetailPage />} />

            {/* Latihan TKA — soal kompleks (Benar/Salah & Jawaban Ganda) */}
            <Route path="tka-latihan" element={<TkaQuizPage />} />

            {/* Jadwal Belajar */}
            <Route
              path="learning-schedule"
              element={<StudentLearningSchedulePage />}
            />

            {/* Hasil Belajar */}
            <Route path="results" element={<ResultsPage />} />
            <Route
              path="results/ulangi-soal-salah"
              element={<RetryWrongPage />}
            />
            <Route path="results/:resultId" element={<ResultDetailPage />} />

            {/* Pengembangan Siswa */}
            <Route path="achievements" element={<AchievementsPage />} />
            <Route path="leaderboard" element={<LeaderboardPage />} />
            <Route path="certificates" element={<CertificatesPage />} />
            <Route path="statistics" element={<StatisticsPage />} />
            <Route path="activity" element={<ActivityPage />} />

            {/* Pengaturan */}
            <Route path="settings" element={<StudentSettingsPage />} />
            <Route path="panduan" element={<GuidePage />} />
          </Route>
        </Route>

        {/* Route Admin */}
        <Route element={<ProtectedRoute allowedRole="admin" />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="courses" element={<AdminCoursesPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="exams" element={<AdminExamsPage />} />
            <Route path="questions" element={<AdminQuestionsPage />} />
            <Route path="transactions" element={<AdminTransactionsPage />} />

            {/* Manajemen Premium */}
            <Route
              path="premium-plans"
              element={<AdminPremiumPlansPage />}
            />
            <Route
              path="promos"
              element={<AdminPromoManagementPage />}
            />
            <Route path="referrals" element={<AdminReferralPage />} />

            {/* Laporan dan Pengumuman */}
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="gamification" element={<AdminGamificationPage />} />
            <Route
              path="announcements"
              element={<AdminAnnouncementsPage />}
            />
            <Route path="chats" element={<ChatManagementPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>
        </Route>

        {/* 404 */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default AppRoutes;


