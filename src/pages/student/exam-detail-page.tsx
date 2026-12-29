import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  HelpCircle,
  History,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  BookOpen,
  Play,
  Info,
  RefreshCw,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { DifficultyBadge } from "@/components/shared/exam-card";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/shared/states";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { formatDate, formatDuration } from "@/utils/format";
import { supabase } from "@/lib/supabase";
import type { ExamPackage } from "@/types";
import { cn } from "@/lib/utils";
import { pesanErrorSiswa } from "@/lib/pesan-error";

interface ExamResultHistory {
  id: string;
  examId: string;
  score: number;
  date: string;
}

interface ExamRule {
  title: string;
  description: string;
  icon: typeof Clock;
}

/* ------------------------------------------------------------------ */
/* Dekorasi visual (murni tampilan, tidak interaktif)                  */
/* ------------------------------------------------------------------ */

const patternLine =
  "[--gu-line:rgba(15,118,110,0.10)] dark:[--gu-line:rgba(52,211,153,0.09)]";
const patternLineInverse = "[--gu-line:rgba(167,243,208,0.12)]";

const panelSurface =
  "border border-emerald-200/70 bg-card/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.4)] backdrop-blur-sm dark:border-emerald-900/40";

function ExamDetailStyles() {
  return (
    <style>{`
      @keyframes gu-drift {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(22px, -16px, 0) scale(1.07); }
      }
      @keyframes gu-drift-rev {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(-20px, 14px, 0) scale(1.06); }
      }
      @keyframes gu-float {
        0%, 100% { transform: translate3d(0, 0, 0); }
        50% { transform: translate3d(0, -10px, 0); }
      }
      @keyframes gu-reveal {
        from { opacity: 0; transform: translate3d(0, 14px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-drift { animation: gu-drift 20s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 24s ease-in-out infinite; }
      .gu-float { animation: gu-float 8s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 40px 40px;
        -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 0%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 80% 70% at 50% 0%, #000 20%, transparent 100%);
      }
      .gu-grid-hero {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 36px 36px;
        -webkit-mask-image: radial-gradient(ellipse 85% 85% at 70% 30%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 85% 85% at 70% 30%, #000 20%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-float, .gu-reveal {
          animation: none !important;
        }
      }
    `}</style>
  );
}

function DecorLayer({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {children}
    </div>
  );
}

export default function StudentExamDetailPage() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { openUpgrade } = useUpgradeModal();

  const [exam, setExam] = useState<ExamPackage | null>(null);
  const [history, setHistory] = useState<ExamResultHistory[]>([]);

  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Status Premium akun siswa
  const [isPremium, setIsPremium] = useState(false);

  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);

  // =========================================================
  // FETCH RIWAYAT PENGERJAAN
  // =========================================================

  const fetchHistory = useCallback(async (userId: string) => {
    if (!examId) {
      setHistory([]);
      setHistoryLoading(false);
      return;
    }

    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const { data, error: attemptError } = await supabase
        .from("exam_attempts")
        .select("id, exam_id, score, created_at")
        .eq("exam_id", examId)
        .eq("user_id", userId)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        // Cukup 10 hasil terakhir yang ditampilkan.
        .limit(10);

      if (attemptError) throw attemptError;

      const formattedHistory: ExamResultHistory[] = (data || []).map(
        (item) => ({
          id: item.id,
          examId: item.exam_id,
          score: Number(item.score ?? 0),
          date: item.created_at,
        })
      );

      setHistory(formattedHistory);
    } catch (err: unknown) {
      console.error("Gagal memuat riwayat ujian:", err);

      setHistory([]);
      setHistoryError(
        pesanErrorSiswa(err, "Terjadi kesalahan saat memuat riwayat ujian.")
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [examId]);

  // =========================================================
  // FETCH DETAIL PAKET DAN STATUS PREMIUM
  // =========================================================

  const fetchExamDetail = useCallback(async () => {
    if (!examId) {
      setError("Alamat paket ujian tidak valid. Buka paketnya dari daftar Paket Ujian, ya.");
      setLoading(false);
      return null;
    }

    setLoading(true);
    setError(null);
    setExam(null);
    setIsPremium(false);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        throw new Error(
          "Sesi login tidak ditemukan. Silakan login kembali."
        );
      }

      // Riwayat tidak bergantung pada profil/paket: mulai sekarang,
      // berjalan paralel. Kegagalannya ditangani di fetchHistory
      // sendiri (historyError), tidak menggagalkan detail.
      void fetchHistory(user.id);

      // -------------------------------------------------------
      // CEK STATUS PREMIUM SISWA + DETAIL PAKET (paralel)
      // -------------------------------------------------------

      const [
        { data: profile, error: profileError },
        { data, error: examError },
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("plan, is_premium, premium_until")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("exam_packages")
          // Kolom eksplisit yang benar-benar dipakai halaman ini,
          // bukan select("*") seluruh kolom paket.
          .select(
            "id, title, description, category, level, difficulty, duration, duration_minutes, question_count, total_questions, premium, status"
          )
          .eq("id", examId)
          .maybeSingle(),
      ]);

      if (profileError) throw profileError;

      const premiumUntil = profile?.premium_until
        ? new Date(profile.premium_until).getTime()
        : 0;

      const premiumActive =
        profile?.plan === "Premium" &&
        profile?.is_premium === true &&
        Number.isFinite(premiumUntil) &&
        premiumUntil > Date.now();

      setIsPremium(premiumActive);

      if (examError) throw examError;

      if (!data) {
        throw new Error(
          "Paket ujian ini tidak bisa dibuka dari akunmu. Paket ditampilkan untuk kelas di profilmu — bila kelasmu sudah berubah, perbarui di Pengaturan, lalu buka lagi dari daftar Paket Ujian."
        );
      }

      const duration =
        Number(data.duration ?? data.duration_minutes) || 30;

      const questionCount =
        Number(data.question_count ?? data.total_questions) || 0;

      const safeExam: ExamPackage = {
        id: data.id,
        title: data.title || "Tanpa Judul",
        description:
          data.description || "Belum ada deskripsi.",
        category: data.category || "Umum",
        level: data.level || "SMA",
        difficulty: data.difficulty || "Sedang",
        duration,
        questionCount,
        // Kolom participants tidak ada di exam_packages; selalu 0.
        participants: 0,
        premium: Boolean(data.premium),
        status: data.status || "Published",
        questionIds: [],
      };

      setExam(safeExam);

      return user;
    } catch (err: unknown) {
      console.error("Gagal memuat detail paket ujian:", err);

      setError(
        pesanErrorSiswa(err, "Terjadi kesalahan saat memuat paket ujian.")
      );

      return null;
    } finally {
      setLoading(false);
    }
  }, [examId, fetchHistory]);

  // =========================================================
  // LOAD DATA
  // =========================================================

  const fetchData = useCallback(async () => {
    setHistory([]);
    setHistoryError(null);
    setHistoryLoading(true);

    const user = await fetchExamDetail();

    if (!user) {
      // Riwayat hanya dimulai bila sesi valid (di fetchExamDetail).
      setHistoryLoading(false);
    }
  }, [fetchExamDetail]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // =========================================================
  // LOADING & ERROR STATE
  // =========================================================

  if (loading) {
    return <PageSkeleton />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={fetchData} />;
  }

  if (!exam) {
    return (
      <EmptyState
        title="Paket ujian ini belum bisa dibuka"
        description="Paket ditampilkan untuk kelas di profilmu. Bila kelasmu sudah berubah, perbarui di Pengaturan, lalu buka lagi dari daftar Paket Ujian."
        action={
          <Button onClick={() => navigate("/dashboard/exams")}>
            Kembali ke paket ujian
          </Button>
        }
      />
    );
  }

  // =========================================================
  // START EXAM
  // =========================================================

  const handleStartExam = () => {
    // Hanya siswa tanpa Premium aktif yang diarahkan ke upgrade.
    if (exam.premium && !isPremium) {
      openUpgrade();
      return;
    }

    setAgreed(false);
    setOpen(true);
  };

  const handleConfirmStart = () => {
    if (!agreed) return;

    setOpen(false);

    navigate(`/dashboard/exams/${exam.id}/attempt`);
  };

  // =========================================================
  // EXAM RULES
  // =========================================================

  const rules: ExamRule[] = [
    {
      title: "Perhatikan waktu pengerjaan",
      description: `Waktu yang tersedia adalah ${formatDuration(
        exam.duration
      )}. Timer akan berjalan otomatis setelah ujian dimulai.`,
      icon: Clock,
    },
    {
      title: "Pilih jawaban dengan teliti",
      description:
        "Setiap soal memiliki satu jawaban benar. Kamu dapat mengubah jawaban sebelum mengumpulkan ujian.",
      icon: Target,
    },
    {
      title: "Gunakan navigasi soal",
      description:
        "Kamu dapat berpindah ke nomor soal tertentu dan menandai soal yang masih diragukan.",
      icon: ClipboardList,
    },
    {
      title: "Perhatikan batas waktu",
      description:
        "Ujian akan dikumpulkan secara otomatis ketika waktu pengerjaan berakhir.",
      icon: ShieldCheck,
    },
  ];

  // =========================================================
  // EXAM STATISTICS
  // =========================================================

  const examStats = [
    {
      label: "Durasi",
      value: formatDuration(exam.duration),
      icon: Clock,
      description: "Waktu pengerjaan",
      color: "text-sky-600 dark:text-sky-400",
      background: "bg-sky-500/10",
      glow: "bg-sky-400/20 dark:bg-sky-500/10",
    },
    {
      label: "Jumlah soal",
      value: `${exam.questionCount} soal`,
      icon: HelpCircle,
      description: "Total pertanyaan",
      color: "text-violet-600 dark:text-violet-400",
      background: "bg-violet-500/10",
      glow: "bg-violet-400/20 dark:bg-violet-500/10",
    },
    {
      label: "Tingkat",
      value: exam.difficulty,
      icon: Target,
      description: "Kesulitan ujian",
      color: "text-amber-600 dark:text-amber-400",
      background: "bg-amber-500/10",
      glow: "bg-amber-400/20 dark:bg-amber-500/10",
    },
    {
      label: "Peserta",
      value: exam.participants.toLocaleString("id-ID"),
      icon: Users,
      description: "Jumlah peserta",
      color: "text-emerald-600 dark:text-emerald-400",
      background: "bg-emerald-500/10",
      glow: "bg-emerald-400/25 dark:bg-emerald-500/10",
    },
  ];

  // =========================================================
  // MAIN PAGE
  // =========================================================

  return (
    <div className="relative isolate w-full space-y-6 pb-12 text-foreground">
      <ExamDetailStyles />

      <DecorLayer>
        <div className={`gu-grid absolute inset-0 ${patternLine}`} />
        <div className="gu-drift absolute -right-24 top-40 h-80 w-80 rounded-full bg-emerald-300/30 blur-3xl dark:bg-emerald-600/10" />
        <div className="gu-drift-rev absolute -left-24 top-2/3 h-72 w-72 rounded-full bg-teal-300/25 blur-3xl dark:bg-teal-600/10" />
      </DecorLayer>

      {/* NAVIGATION */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard/exams"
          className="group inline-flex items-center gap-2 rounded-xl border border-transparent px-3 py-2 text-sm font-semibold text-muted-foreground transition-all hover:border-emerald-200/70 hover:bg-card/80 hover:text-foreground dark:hover:border-emerald-900/40"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Kembali ke Paket Ujian
        </Link>

        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/70 bg-card/70 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur dark:border-emerald-900/40">
          <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          GradeUp Exam Center
        </div>
      </div>

      {/* HERO */}
      <section className="gu-reveal relative isolate overflow-hidden rounded-[28px] border border-emerald-400/25 bg-slate-950 shadow-[0_30px_80px_-35px_rgba(6,78,59,0.65)] ring-1 ring-inset ring-white/10">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-emerald-700 via-teal-800 to-slate-950" />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_15%_0%,rgba(52,211,153,0.28),transparent_50%),radial-gradient(circle_at_95%_100%,rgba(34,211,238,0.16),transparent_45%)]"
        />

        <div
          aria-hidden="true"
          className={`gu-grid-hero pointer-events-none absolute inset-0 -z-10 ${patternLineInverse}`}
        />

        <div
          aria-hidden="true"
          className="gu-drift pointer-events-none absolute -right-20 -top-28 -z-10 h-80 w-80 rounded-full bg-emerald-400/25 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="gu-drift-rev pointer-events-none absolute -bottom-32 left-1/3 -z-10 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 -z-10 h-64 w-64 rounded-full border border-emerald-300/15"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[30%] top-0 -z-10 hidden h-24 w-24 rotate-12 rounded-3xl border border-white/10 bg-white/5 sm:block"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-emerald-200/60 to-transparent"
        />

        <div
          aria-hidden="true"
          className="gu-float pointer-events-none absolute right-6 top-6 hidden opacity-[0.08] sm:block"
        >
          <ClipboardCheck className="h-52 w-52 text-white" />
        </div>

        <div className="relative p-6 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-100 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              Detail Paket Ujian
            </span>

            <Badge className="border-0 bg-white text-emerald-800 hover:bg-white">
              {exam.category}
            </Badge>

            <Badge className="border border-white/20 bg-white/10 text-white hover:bg-white/15">
              {exam.level}
            </Badge>

            {exam.premium && (
              <Badge className="border border-amber-300/30 bg-amber-400/15 text-amber-200 hover:bg-amber-400/20">
                <Lock className="mr-1 h-3 w-3" />
                PREMIUM
              </Badge>
            )}
          </div>

          <div className="mt-6 max-w-3xl">
            <h1 className="text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
              {exam.title}
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-50/80 sm:text-base">
              {exam.description}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-black/10 backdrop-blur-md">
              <BookOpen className="h-4 w-4 text-emerald-200" />
              {exam.questionCount} Pertanyaan
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-black/10 backdrop-blur-md">
              <Clock className="h-4 w-4 text-emerald-200" />
              {formatDuration(exam.duration)}
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-black/10 backdrop-blur-md">
              <Users className="h-4 w-4 text-emerald-200" />
              {exam.participants.toLocaleString("id-ID")} Peserta
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* STATISTICS */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {examStats.map((stat) => {
              const Icon = stat.icon;

              return (
                <Card
                  key={stat.label}
                  className={`group relative overflow-hidden rounded-2xl transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-400/60 hover:shadow-[0_24px_50px_-28px_rgba(15,118,110,0.5)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${panelSurface}`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -bottom-12 -right-12 h-32 w-32 rounded-full blur-3xl ${stat.glow}`}
                  />

                  <CardContent className="relative p-4">
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-xl",
                        stat.background,
                        stat.color
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <p className="mt-4 text-xs font-medium text-muted-foreground">
                      {stat.label}
                    </p>

                    <p className="mt-1 text-lg font-black tracking-tight text-foreground sm:text-xl">
                      {stat.value}
                    </p>

                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {stat.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </section>

          {/* INSTRUCTIONS */}
          <Card className={`overflow-hidden rounded-2xl ${panelSurface}`}>
            <CardHeader className="border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-transparent to-teal-50/60 px-5 py-5 dark:border-emerald-900/30 dark:from-emerald-950/30 dark:to-teal-950/20 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-700/20">
                  <ClipboardList className="h-5 w-5" />
                </div>

                <div>
                  <CardTitle className="text-base font-black">
                    Instruksi Ujian
                  </CardTitle>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Baca panduan berikut sebelum memulai
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6">
              <div className="space-y-5">
                {rules.map((rule, index) => {
                  const Icon = rule.icon;

                  return (
                    <div key={rule.title} className="flex gap-3.5">
                      <div className="relative">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <Icon className="h-[18px] w-[18px]" />
                        </div>

                        {index !== rules.length - 1 && (
                          <div className="absolute left-1/2 top-11 h-5 w-px -translate-x-1/2 bg-gradient-to-b from-emerald-300/70 to-transparent dark:from-emerald-700/50" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 pb-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                            0{index + 1}
                          </span>

                          <h3 className="text-sm font-bold text-foreground">
                            {rule.title}
                          </h3>
                        </div>

                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                          {rule.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* PREPARATION NOTE */}
          <div className="relative overflow-hidden rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-50/80 to-sky-500/5 p-4 shadow-sm backdrop-blur-sm dark:from-sky-950/20 dark:to-sky-500/5 sm:p-5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-sky-400/20 blur-3xl dark:bg-sky-500/10"
            />

            <div className="relative flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <Info className="h-4 w-4" />
              </div>

              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Persiapkan dirimu
                </h3>

                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Pastikan perangkat dan koneksi internet siap digunakan.
                  Kerjakan setiap soal dengan teliti dan perhatikan waktu
                  yang tersedia.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR */}
        <aside className="space-y-5 lg:sticky lg:top-5">
          {/* START EXAM CARD */}
          <Card className={`relative overflow-hidden rounded-2xl shadow-[0_24px_60px_-30px_rgba(15,118,110,0.55)] ${panelSurface}`}>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-emerald-400/25 blur-3xl dark:bg-emerald-500/10"
            />

            <div className="relative h-1.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

            <CardContent className="relative space-y-5 p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Status Paket
                </span>

                {exam.premium ? (
                  <Badge variant="warning">
                    {isPremium ? (
                      <>
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Premium Aktif
                      </>
                    ) : (
                      <>
                        <Lock className="mr-1 h-3 w-3" />
                        Premium
                      </>
                    )}
                  </Badge>
                ) : (
                  <Badge variant="success">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    Gratis
                  </Badge>
                )}
              </div>

              <div>
                <h2 className="text-xl font-black tracking-tight text-foreground">
                  {exam.premium
                    ? isPremium
                      ? "Premium Aktif"
                      : "Akses Premium"
                    : "Siap untuk ujian?"}
                </h2>

                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {exam.premium
                    ? isPremium
                      ? "Langganan Premium kamu aktif. Kamu dapat mengerjakan paket ujian ini."
                      : "Paket ini termasuk konten Premium GradeUp. Upgrade untuk mendapatkan akses."
                    : "Pastikan kamu sudah memahami instruksi sebelum masuk ke ruang ujian."}
                </p>
              </div>

              <div className="space-y-3 rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-3.5 dark:border-emerald-900/40 dark:from-emerald-950/25">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Durasi</span>

                  <span className="font-bold text-foreground">
                    {formatDuration(exam.duration)}
                  </span>
                </div>

                <div className="h-px bg-emerald-100 dark:bg-emerald-900/30" />

                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Jumlah soal</span>

                  <span className="font-bold text-foreground">
                    {exam.questionCount} soal
                  </span>
                </div>

                <div className="h-px bg-emerald-100 dark:bg-emerald-900/30" />

                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Kesulitan</span>

                  <DifficultyBadge difficulty={exam.difficulty} />
                </div>
              </div>

              <Button
                size="lg"
                className="h-12 w-full gap-2 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 font-bold text-white shadow-lg shadow-emerald-600/25 transition-all hover:from-emerald-600 hover:to-teal-700 hover:shadow-xl"
                onClick={handleStartExam}
              >
                {exam.premium && !isPremium ? (
                  <>
                    <Lock className="h-4 w-4" />
                    Upgrade untuk Mulai
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    Mulai Ujian
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>

              <div className="flex items-start gap-2 text-[10px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />

                <span>
                  Jawaban dan hasil ujian diproses melalui sistem GradeUp
                  dan disimpan sesuai mekanisme pengerjaan ujian.
                </span>
              </div>
            </CardContent>
          </Card>

          {/* HISTORY */}
          <Card className={`overflow-hidden rounded-2xl ${panelSurface}`}>
            <CardHeader className="border-b border-emerald-100 bg-gradient-to-r from-emerald-50/70 via-transparent to-teal-50/50 px-5 py-4 dark:border-emerald-900/30 dark:from-emerald-950/25 dark:to-teal-950/15">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    <History className="h-4 w-4" />
                  </div>

                  <div>
                    <CardTitle className="text-sm font-black">
                      Riwayat Pengerjaan
                    </CardTitle>

                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      Hasil pengerjaan paket ini
                    </p>
                  </div>
                </div>

                {!historyLoading && !historyError && (
                  <Badge variant="muted">
                    {history.length} hasil
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-4">
              {historyLoading ? (
                <div className="space-y-3 py-4">
                  <div className="h-12 animate-pulse rounded-xl bg-muted" />
                  <div className="h-12 animate-pulse rounded-xl bg-muted" />
                </div>
              ) : historyError ? (
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-center">
                  <AlertTriangle className="mx-auto h-6 w-6 text-rose-500" />

                  <p className="mt-2 text-xs font-bold text-foreground">
                    Riwayat gagal dimuat
                  </p>

                  <p className="mt-1 break-words text-[10px] leading-relaxed text-muted-foreground">
                    {historyError}
                  </p>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void (async () => {
                        const {
                          data: { user },
                        } = await supabase.auth.getUser();

                        if (user) {
                          await fetchHistory(user.id);
                        } else {
                          setHistoryError(
                            "Sesi login tidak ditemukan. Silakan login kembali."
                          );
                        }
                      })();
                    }}
                    className="mt-3 gap-2 rounded-lg"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Coba lagi
                  </Button>
                </div>
              ) : history.length === 0 ? (
                <div className="py-6 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                    <FileText className="h-5 w-5" />
                  </div>

                  <p className="mt-3 text-xs font-bold text-foreground">
                    Belum ada riwayat
                  </p>

                  <p className="mt-1 text-[10px] text-muted-foreground">
                    Hasil pengerjaan paket ini akan muncul di sini setelah
                    ujian dikumpulkan.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => (
                    <Link
                      key={item.id}
                      to={`/dashboard/results/${item.id}`}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-emerald-200/60 bg-background/70 p-3 transition-all hover:border-emerald-500/50 hover:bg-emerald-50/70 dark:border-emerald-900/40 dark:hover:bg-emerald-950/30"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-700/20">
                          <ClipboardCheck className="h-4 w-4" />
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-foreground">
                            Hasil Ujian
                          </p>

                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {item.date
                              ? formatDate(item.date)
                              : "Tanggal tidak tersedia"}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          {item.score}
                        </span>

                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-1" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* CONFIRMATION DIALOG */}
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);

          if (!nextOpen) {
            setAgreed(false);
          }
        }}
      >
        {/* HP: tinggi dialog dibatasi viewport yang benar-benar terlihat
            (dvh, bukan vh yang tertutup bar alamat browser). Konten
            tengah yang bergulir; footer berisi persetujuan + tombol
            selalu terlihat di bawah. */}
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-xl flex-col gap-0 overflow-hidden rounded-2xl border-emerald-200/70 bg-card p-0 dark:border-emerald-900/50 sm:max-h-[90dvh]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500"
          />

          {/* Area konten yang bergulir */}
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 pb-5 pt-6 sm:px-6">
          <DialogHeader>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-700/25">
              <ClipboardCheck className="h-6 w-6" />
            </div>

            <DialogTitle className="text-xl font-black">
              Siap memulai ujian?
            </DialogTitle>

            <DialogDescription className="text-sm leading-relaxed">
              Pastikan kamu sudah memahami seluruh ketentuan berikut
              untuk paket ujian{" "}
              <strong className="text-foreground">{exam.title}</strong>.
            </DialogDescription>
          </DialogHeader>

          {/* EXAM SUMMARY */}
          <div className="my-2 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-3 dark:border-emerald-900/40 dark:from-emerald-950/25">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span className="text-[10px] font-semibold">Durasi</span>
              </div>

              <p className="mt-2 text-sm font-black text-foreground">
                {formatDuration(exam.duration)}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-3 dark:border-emerald-900/40 dark:from-emerald-950/25">
              <div className="flex items-center gap-2 text-muted-foreground">
                <HelpCircle className="h-4 w-4" />
                <span className="text-[10px] font-semibold">
                  Jumlah soal
                </span>
              </div>

              <p className="mt-2 text-sm font-black text-foreground">
                {exam.questionCount} soal
              </p>
            </div>
          </div>

          {/* RULES */}
          <div className="space-y-3">
            {rules.map((rule, index) => {
              const Icon = rule.icon;

              return (
                <div key={rule.title} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground">
                      {index + 1}. {rule.title}
                    </p>

                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {rule.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* WARNING */}
          <div className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-50/80 to-amber-500/5 p-3.5 dark:from-amber-950/20 dark:to-amber-500/5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />

              <div>
                <p className="text-xs font-bold text-foreground">
                  Perhatikan sebelum memulai
                </p>

                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Setelah masuk ke ruang ujian, perhatikan timer dan
                  ikuti petunjuk pengerjaan. Pastikan kamu siap sebelum
                  melanjutkan.
                </p>
              </div>
            </div>
          </div>

          </div>

          {/* ACTIONS: footer menempel di bawah dialog, tidak ikut bergulir */}
          <DialogFooter className="sticky bottom-0 z-10 shrink-0 flex-col gap-3 border-t border-emerald-200/70 bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-emerald-900/50 sm:flex-col sm:justify-start sm:gap-3 sm:px-6">
            {/* AGREEMENT */}
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200/70 bg-muted/30 p-3.5 dark:border-emerald-900/40">
              <Checkbox
                id="agree"
                checked={agreed}
                onCheckedChange={(value) => setAgreed(value === true)}
                className="mt-0.5"
              />

              <Label
                htmlFor="agree"
                className="cursor-pointer text-xs font-medium leading-relaxed text-muted-foreground"
              >
                Saya sudah membaca dan memahami instruksi serta siap
                mengerjakan ujian ini.
              </Label>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  setAgreed(false);
                }}
                className="min-h-11 rounded-xl"
              >
                Batal
              </Button>

              <Button
                type="button"
                disabled={!agreed}
                onClick={handleConfirmStart}
                className="min-h-11 gap-2 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 font-bold text-white shadow-lg shadow-emerald-700/25 hover:from-emerald-600 hover:to-teal-700"
              >
                <Play className="h-4 w-4 fill-current" />
                Mulai Sekarang
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
