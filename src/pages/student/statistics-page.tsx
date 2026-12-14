import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  CircleHelp,
  Clock,
  GraduationCap,
  Lightbulb,
  Medal,
  Minus,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PageHeader } from "@/components/shared/page-header";
import {
  ChartCard,
  axisProps,
  chartGridProps,
  chartTooltipStyle,
} from "@/components/shared/chart-card";
import { StatCard } from "@/components/shared/stat-card";
import { PageSkeleton, EmptyState } from "@/components/shared/states";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CHART_COLORS } from "@/constants";
import { supabase } from "@/lib/supabase";

interface ScoreTrendData {
  tanggal: string;
  tanggalLengkap: string;
  paket: string;
  kategori: string;
  skor: number;
  benar: number;
  salah: number;
  lulus: boolean;
}

interface CategoryPerformanceData {
  kategori: string;
  skor: number;
  totalSoal: number;
  benar: number;
  salah: number;
  ujian: number;
}

interface AnswerBreakdownData {
  name: string;
  value: number;
  total: number;
}

interface LearningInsightResult {
  title: string;
  type: "warning" | "success" | "balanced" | "info";
  description: string;
  actionPlan: string[];
}

interface ProfileStatistics {
  totalXP: number;
  level: number;
  totalArticlesRead: number;
}

interface CourseStatistics {
  completedLessons: number;
  totalLessons: number;
  completedCourses: number;
  courseCount: number;
  courseXP: number;
  totalStudySeconds: number;
}

interface ExamStatistics {
  totalExams: number;
  scoredExams: number;
  averageScore: number;
  highestScore: number;
  passCount: number;
  passRate: number;
  totalQuestions: number;
  answeredQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  unansweredQuestions: number;
}

const pieColors = [
  CHART_COLORS.secondary,
  CHART_COLORS.danger,
  "#94a3b8",
];

/* ------------------------------------------------------------------ */
/* Tooltip grafik (informatif, mengikuti tema hijau/mint)              */
/* ------------------------------------------------------------------ */

const tooltipShell =
  "max-w-[260px] rounded-2xl border border-emerald-900/10 bg-white/95 px-3.5 py-3 shadow-[0_18px_40px_-18px_rgba(6,78,59,0.45)] backdrop-blur-sm dark:border-emerald-400/15 dark:bg-slate-900/95";

function ScoreTrendTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload as ScoreTrendData;
  return (
    <div className={tooltipShell}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
        {item.tanggalLengkap}
      </p>
      <p className="mt-1 text-sm font-bold leading-snug text-foreground">
        {item.paket}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{item.kategori}</p>
      <div className="mt-2.5 flex items-end justify-between gap-4 border-t border-emerald-900/10 pt-2.5 dark:border-emerald-400/10">
        <span className="text-xs font-medium text-muted-foreground">Skor</span>
        <span className="text-xl font-black tabular-nums leading-none text-emerald-700 dark:text-emerald-400">
          {item.skor}
          <span className="text-xs font-bold text-muted-foreground">/100</span>
        </span>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {item.benar} benar · {item.salah} salah ·{" "}
        <span
          className={
            item.lulus
              ? "font-semibold text-emerald-700 dark:text-emerald-400"
              : "font-semibold text-rose-600 dark:text-rose-400"
          }
        >
          {item.lulus ? "Lulus" : "Belum lulus"}
        </span>
      </p>
    </div>
  );
}

function CategoryTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload as CategoryPerformanceData;
  return (
    <div className={tooltipShell}>
      <p className="text-sm font-bold leading-snug text-foreground">
        {item.kategori}
      </p>
      <div className="mt-2 flex items-end justify-between gap-4">
        <span className="text-xs font-medium text-muted-foreground">
          Rata-rata skor
        </span>
        <span className="text-xl font-black tabular-nums leading-none text-emerald-700 dark:text-emerald-400">
          {item.skor}
          <span className="text-xs font-bold text-muted-foreground">/100</span>
        </span>
      </div>
      <p className="mt-1.5 border-t border-emerald-900/10 pt-2 text-xs text-muted-foreground dark:border-emerald-400/10">
        {item.ujian} ujian · {item.benar} benar · {item.salah} salah
      </p>
    </div>
  );
}

function AnswerTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const total = (item.payload?.total as number) || 0;
  const percent = total ? Math.round((item.value / total) * 100) : 0;
  return (
    <div className={tooltipShell}>
      <p className="flex items-center gap-2 text-sm font-bold text-foreground">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: item.payload?.fill || item.color }}
        />
        {item.name}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {Number(item.value).toLocaleString("id-ID")} soal · {percent}% dari
        total
      </p>
    </div>
  );
}

const emptyExamStatistics: ExamStatistics = {
  totalExams: 0,
  scoredExams: 0,
  averageScore: 0,
  highestScore: 0,
  passCount: 0,
  passRate: 0,
  totalQuestions: 0,
  answeredQuestions: 0,
  correctAnswers: 0,
  wrongAnswers: 0,
  unansweredQuestions: 0,
};

const emptyCourseStatistics: CourseStatistics = {
  completedLessons: 0,
  totalLessons: 0,
  completedCourses: 0,
  courseCount: 0,
  courseXP: 0,
  totalStudySeconds: 0,
};

const emptyProfileStatistics: ProfileStatistics = {
  totalXP: 0,
  level: 1,
  totalArticlesRead: 0,
};

/* ------------------------------------------------------------------ */
/* Gaya visual (murni tampilan, tidak mengubah logika)                 */
/* ------------------------------------------------------------------ */

const glassCard =
  "rounded-2xl border border-emerald-900/10 bg-white/80 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm transition-all duration-300 hover:border-emerald-400/50 hover:shadow-[0_24px_56px_-28px_rgba(15,118,110,0.45)] motion-reduce:transition-none dark:border-emerald-400/10 dark:bg-slate-900/70 dark:shadow-[0_12px_36px_-24px_rgba(16,185,129,0.25)] dark:hover:border-emerald-500/30";

const glassCardStatic =
  "rounded-2xl border border-emerald-900/10 bg-white/80 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-emerald-400/10 dark:bg-slate-900/70 dark:shadow-[0_12px_36px_-24px_rgba(16,185,129,0.25)]";

const cardHeaderTone =
  "border-b border-emerald-900/10 bg-gradient-to-r from-emerald-50/80 via-transparent to-transparent px-4 py-4 dark:border-emerald-400/10 dark:from-emerald-500/10 sm:px-6";

const innerTile =
  "rounded-xl border border-emerald-900/10 bg-emerald-50/50 dark:border-emerald-400/10 dark:bg-slate-800/50";

const patternLine =
  "[--gu-line:rgba(15,118,110,0.10)] dark:[--gu-line:rgba(52,211,153,0.08)]";

function StatsStyles() {
  return (
    <style>{`
      @keyframes gu-drift {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(18px, -14px, 0) scale(1.06); }
      }
      @keyframes gu-drift-rev {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(-16px, 12px, 0) scale(1.05); }
      }
      @keyframes gu-reveal {
        from { opacity: 0; transform: translate3d(0, 12px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-drift { animation: gu-drift 22s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 26s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 44px 44px;
        -webkit-mask-image: radial-gradient(ellipse 60% 80% at 50% 0%, #000 5%, transparent 100%);
        mask-image: radial-gradient(ellipse 60% 80% at 50% 0%, #000 5%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-reveal {
          animation: none !important;
        }
      }
    `}</style>
  );
}

function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10"
    >
      <div className={`gu-grid absolute inset-x-0 top-0 h-[36rem] ${patternLine}`} />
      <div className="gu-drift absolute right-0 top-0 h-[26rem] w-[26rem] rounded-full bg-emerald-300/30 blur-[110px] dark:bg-emerald-500/10" />
      <div className="gu-drift-rev absolute left-0 top-1/3 h-[24rem] w-[24rem] rounded-full bg-teal-300/25 blur-[110px] dark:bg-teal-600/10" />
      <div className="absolute bottom-0 right-1/4 h-[22rem] w-[22rem] rounded-full bg-emerald-300/20 blur-[110px] dark:bg-emerald-700/10" />
    </div>
  );
}

function SectionHeading({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
        {icon}
      </span>
      <h2 className="text-base font-extrabold text-foreground">{children}</h2>
    </div>
  );
}

function safeNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getScoreColor(score: number) {
  if (score >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 65) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

function getScoreLabel(score: number) {
  if (score >= 85) return "Sangat Baik";
  if (score >= 75) return "Baik";
  if (score >= 65) return "Cukup";
  return "Perlu Ditingkatkan";
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));

  if (seconds < 60) return `${seconds} dtk`;

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours <= 0) return `${minutes} mnt`;

  return minutes > 0 ? `${hours} jam ${minutes} mnt` : `${hours} jam`;
}

function getQuestionCount(attempt: any): number {
  const storedCount = safeNumber(attempt.total_questions, -1);

  if (storedCount >= 0) return storedCount;

  if (
    attempt.answers &&
    typeof attempt.answers === "object" &&
    !Array.isArray(attempt.answers)
  ) {
    return Object.keys(attempt.answers).length;
  }

  return 0;
}

function getAnswerCounts(attempt: any, questionCount: number) {
  let correct = safeNumber(attempt.correct_count, NaN);
  let wrong = safeNumber(
    attempt.wrong_count ?? attempt.incorrect_count,
    NaN,
  );

  const hasCorrect = Number.isFinite(correct);
  const hasWrong = Number.isFinite(wrong);

  if (!hasCorrect && !hasWrong) {
    correct = Math.round(
      (Math.max(0, Math.min(100, safeNumber(attempt.score))) / 100) *
        questionCount,
    );
    wrong = Math.max(0, questionCount - correct);
  } else if (!hasCorrect) {
    correct = Math.max(0, questionCount - wrong);
  } else if (!hasWrong) {
    wrong = Math.max(0, questionCount - correct);
  } else if (correct === 0 && wrong === 0 && questionCount > 0) {
    correct = Math.round(
      (Math.max(0, Math.min(100, safeNumber(attempt.score))) / 100) *
        questionCount,
    );
    wrong = Math.max(0, questionCount - correct);
  }

  correct = Math.max(0, Math.min(questionCount, correct));
  wrong = Math.max(0, Math.min(questionCount - correct, wrong));

  return {
    correct,
    wrong,
    unanswered: Math.max(0, questionCount - correct - wrong),
  };
}

/**
 * Ambil lesson_id dari satu aktivitas belajar.
 * LessonLearningPage selalu menulis lesson_id di metadata; sebagai
 * cadangan untuk aktivitas baca lama, pakai reference_id — TAPI hanya
 * untuk activity_type "reading", karena pada practice reference_id
 * menyimpan assessment_id, bukan lesson_id.
 */
function getActivityLessonId(activity: any): string | null {
  const metadata = activity?.metadata;

  if (metadata && typeof metadata === "object") {
    const lessonId = metadata.lesson_id;

    if (typeof lessonId === "string" && lessonId.trim()) {
      return lessonId;
    }
  }

  if (
    activity?.activity_type === "reading" &&
    typeof activity?.reference_id === "string" &&
    activity.reference_id.trim()
  ) {
    return activity.reference_id;
  }

  return null;
}

function generateDetailedLearningInsight(
  categories: CategoryPerformanceData[],
  accuracy: number,
  examCount: number,
): LearningInsightResult {
  if (examCount === 0 || categories.length === 0) {
    return {
      title: "Mulai Perjalanan Belajarmu",
      type: "info",
      description:
        "Belum tersedia cukup data untuk menganalisis performa. Selesaikan beberapa ujian agar GradeUp dapat menampilkan pola perkembangan belajarmu.",
      actionPlan: [
        "Mulai dengan satu paket ujian yang sesuai dengan jenjangmu.",
        "Periksa pembahasan setelah menyelesaikan ujian.",
        "Pantau perkembangan nilai setelah mengikuti beberapa evaluasi.",
      ],
    };
  }

  const best = [...categories].sort((a, b) => b.skor - a.skor)[0];
  const weakest = [...categories].sort((a, b) => a.skor - b.skor)[0];

  if (best.skor >= 85 && weakest.skor < 70 && best.kategori !== weakest.kategori) {
    return {
      title: "Ada Kategori yang Perlu Ditingkatkan",
      type: "warning",
      description: `Hasil terbaikmu ada pada kategori ${best.kategori} (${best.skor}%), sedangkan kategori ${weakest.kategori} masih ${weakest.skor}%. Fokus berikutnya adalah memperkuat kategori dengan nilai lebih rendah.`,
      actionPlan: [
        `Prioritaskan latihan pada kategori ${weakest.kategori}.`,
        "Gunakan pembahasan ujian untuk mengenali pola kesalahan.",
        "Lakukan evaluasi ulang setelah mempelajari materi terkait.",
      ],
    };
  }

  if (accuracy >= 85) {
    return {
      title: "Performa Evaluasi Sangat Baik",
      type: "success",
      description: `Akurasi jawabanmu mencapai ${accuracy}%. Hasil ini menunjukkan ketepatan yang sangat baik pada soal-soal yang telah dijawab.`,
      actionPlan: [
        "Pertahankan konsistensi belajar dan evaluasi secara berkala.",
        "Coba soal penalaran dan penerapan konsep.",
        "Perhatikan juga waktu pengerjaan agar semakin efisien.",
      ],
    };
  }

  if (accuracy >= 70) {
    return {
      title: "Perkembangan Belajar yang Positif",
      type: "balanced",
      description: `Akurasi jawaban berada di angka ${accuracy}%. Kamu sudah memiliki dasar yang cukup dan masih memiliki peluang untuk meningkatkan ketepatan.`,
      actionPlan: [
        "Ulas kembali soal yang pernah dijawab salah.",
        `Prioritaskan latihan pada kategori ${weakest.kategori}.`,
        "Lakukan latihan secara konsisten dan pantau perubahan nilai.",
      ],
    };
  }

  return {
    title: "Saatnya Memperkuat Pemahaman",
    type: "warning",
    description: `Akurasi jawaban saat ini ${accuracy}%. Hasil evaluasi menunjukkan bahwa beberapa konsep masih perlu dipelajari kembali.`,
    actionPlan: [
      `Mulai dengan mengevaluasi hasil ujian kategori ${weakest.kategori}.`,
      "Baca kembali materi pembelajaran sebelum mengerjakan evaluasi berikutnya.",
      "Pelajari penjelasan jawaban agar kesalahan yang sama tidak terulang.",
    ],
  };
}

export default function StatisticsPage() {
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [scoreTrend, setScoreTrend] = useState<ScoreTrendData[]>([]);
  const [categoryPerformance, setCategoryPerformance] = useState<
    CategoryPerformanceData[]
  >([]);
  const [answerBreakdown, setAnswerBreakdown] = useState<
    AnswerBreakdownData[]
  >([]);

  const [examStats, setExamStats] =
    useState<ExamStatistics>(emptyExamStatistics);

  const [profileStats, setProfileStats] = useState<ProfileStatistics>(
    emptyProfileStatistics,
  );

  const [courseStats, setCourseStats] =
    useState<CourseStatistics>(emptyCourseStatistics);

  useEffect(() => {
    let active = true;

    async function fetchAnalyticsData() {
      try {
        setLoading(true);
        setErrorMessage("");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error(
            "Sesi pengguna tidak ditemukan. Silakan masuk kembali.",
          );
        }

        const [
          attemptsResult,
          packagesResult,
          profileResult,
          activitiesResult,
          lessonsResult,
          modulesResult,
          coursesResult,
        ] = await Promise.all([
          supabase
            .from("exam_attempts")
            // Kolom eksplisit saja: select("*") ikut menarik
            // question_snapshot/question_ids dan kolom lain yang
            // tidak dipakai statistik. "answers" tetap diambil
            // karena jumlah soal data lama dihitung darinya bila
            // total_questions kosong.
            .select(
              "exam_id, score, correct_count, wrong_count, total_questions, is_passed, created_at, answers"
            )
            .eq("user_id", user.id)
            .eq("status", "completed")
            .order("created_at", { ascending: true }),

          supabase
            .from("exam_packages")
            .select("id, title, category, passing_score"),

          supabase
            .from("profiles")
            .select("total_xp, level")
            .eq("id", user.id)
            .maybeSingle(),

          // Sumber progres kursus yang benar: learning_activities.
          // lesson_progress tidak pernah ditulis kode mana pun, jadi
          // statistik kursus yang dihitung darinya selalu nol.
          supabase
            .from("learning_activities")
            .select(
              "id, activity_type, reference_id, duration_seconds, status, metadata",
            )
            .eq("user_id", user.id)
            .eq("status", "completed"),

          supabase
            .from("course_lessons")
            .select("id, module_id, xp_reward"),

          supabase
            .from("course_modules")
            .select("id, course_id"),

          supabase
            .from("courses")
            .select("id, title"),
        ]);

        if (attemptsResult.error) throw attemptsResult.error;

        if (!active) return;

        const attempts = attemptsResult.data || [];
        const packages = packagesResult.data || [];

        const packageMap = new Map(
          packages.map((item) => [item.id, item]),
        );

        // Data profil
        if (!profileResult.error && profileResult.data) {
          const profile = profileResult.data;

          // totalArticlesRead diisi dari hitungan nyata
          // learning_activities di bawah, bukan kolom profiles lama
          // yang tidak pernah ditulis.
          setProfileStats((prev) => ({
            ...prev,
            totalXP: safeNumber(profile.total_xp),
            level: Math.max(1, safeNumber(profile.level, 1)),
          }));
        } else {
          setProfileStats(emptyProfileStatistics);
        }

        // Analisis hasil ujian yang telah selesai
        const categoryScores: Record<
          string,
          {
            totalScore: number;
            count: number;
            totalQuestions: number;
            correct: number;
            wrong: number;
          }
        > = {};

        let totalCorrect = 0;
        let totalWrong = 0;
        let totalUnanswered = 0;
        let totalQuestions = 0;
        let totalScore = 0;
        let highestScore = 0;
        let passCount = 0;
        let scoredAttempts = 0;

        const trend: ScoreTrendData[] = [];

        attempts.forEach((item: any) => {
          const score = Math.max(
            0,
            Math.min(100, safeNumber(item.score)),
          );

          // Upaya kosong — diserahkan tanpa menjawab satu soal pun
          // (correct_count + wrong_count = 0) — adalah sesi yang
          // ditinggalkan, bukan hasil belajar. Jangan ikut menghitung
          // rata-rata nilai, akurasi, dan tingkat kelulusan. Total Ujian
          // tetap menghitungnya (totalExams di bawah memakai attempts.length).
          const rawCorrect = safeNumber(item.correct_count, NaN);
          const rawWrong = safeNumber(
            item.wrong_count ?? item.incorrect_count,
            NaN,
          );
          const hasStoredCounts =
            Number.isFinite(rawCorrect) || Number.isFinite(rawWrong);
          const storedAnswered =
            (Number.isFinite(rawCorrect) ? rawCorrect : 0) +
            (Number.isFinite(rawWrong) ? rawWrong : 0);
          const answersCount =
            item.answers &&
            typeof item.answers === "object" &&
            !Array.isArray(item.answers)
              ? Object.keys(item.answers).length
              : 0;
          const isEmptyAttempt = hasStoredCounts
            ? storedAnswered === 0
            : answersCount === 0 && score === 0;

          if (isEmptyAttempt) return;

          scoredAttempts += 1;

          // exam_attempts.exam_id mengarah ke exam_packages.id
          const examPackage = item.exam_id
            ? packageMap.get(item.exam_id)
            : undefined;

          const category = examPackage?.category || "Umum";
          const questionCount = getQuestionCount(item);

          const answerCounts = getAnswerCounts(item, questionCount);

          totalCorrect += answerCounts.correct;
          totalWrong += answerCounts.wrong;
          totalUnanswered += answerCounts.unanswered;
          totalQuestions += questionCount;
          totalScore += score;
          highestScore = Math.max(highestScore, score);

          const passingScore = safeNumber(
            examPackage?.passing_score,
            75,
          );

          const passed =
            typeof item.is_passed === "boolean"
              ? item.is_passed
              : score >= passingScore;

          if (passed) passCount += 1;

          if (!categoryScores[category]) {
            categoryScores[category] = {
              totalScore: 0,
              count: 0,
              totalQuestions: 0,
              correct: 0,
              wrong: 0,
            };
          }

          categoryScores[category].totalScore += score;
          categoryScores[category].count += 1;
          categoryScores[category].totalQuestions += questionCount;
          categoryScores[category].correct += answerCounts.correct;
          categoryScores[category].wrong += answerCounts.wrong;

          const createdAt = new Date(item.created_at);

          trend.push({
            tanggal: Number.isNaN(createdAt.getTime())
              ? "-"
              : createdAt.toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                }),
            tanggalLengkap: Number.isNaN(createdAt.getTime())
              ? "Tanggal tidak tercatat"
              : createdAt.toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }),
            paket: examPackage?.title || "Paket ujian",
            kategori: category,
            skor: score,
            benar: answerCounts.correct,
            salah: answerCounts.wrong,
            lulus: passed,
          });
        });

        const answeredQuestions = totalCorrect + totalWrong;

        const accuracy = answeredQuestions
          ? Math.round((totalCorrect / answeredQuestions) * 100)
          : 0;

        setExamStats({
          totalExams: attempts.length,
          scoredExams: scoredAttempts,
          averageScore: scoredAttempts
            ? Math.round(totalScore / scoredAttempts)
            : 0,
          highestScore,
          passCount,
          passRate: scoredAttempts
            ? Math.round((passCount / scoredAttempts) * 100)
            : 0,
          totalQuestions,
          answeredQuestions,
          correctAnswers: totalCorrect,
          wrongAnswers: totalWrong,
          unansweredQuestions: totalUnanswered,
        });

        setScoreTrend(trend);

        setCategoryPerformance(
          Object.entries(categoryScores)
            .map(([category, data]) => ({
              kategori: category,
              skor: data.count
                ? Math.round(data.totalScore / data.count)
                : 0,
              totalSoal: data.totalQuestions,
              benar: data.correct,
              salah: data.wrong,
              ujian: data.count,
            }))
            .sort((a, b) => b.skor - a.skor),
        );

        setAnswerBreakdown([
          { name: "Benar", value: totalCorrect, total: totalQuestions },
          { name: "Salah", value: totalWrong, total: totalQuestions },
          {
            name: "Belum dijawab",
            value: totalUnanswered,
            total: totalQuestions,
          },
        ]);

        // Statistik kursus dan materi — dihitung dari learning_activities
        // (aktivitas belajar yang benar-benar dicatat LessonLearningPage),
        // bukan lesson_progress yang tidak pernah ditulis kode mana pun.
        const courseQueriesSucceeded =
          !activitiesResult.error &&
          !lessonsResult.error &&
          !modulesResult.error &&
          !coursesResult.error;

        if (courseQueriesSucceeded) {
          const activities = activitiesResult.data || [];
          const lessons = lessonsResult.data || [];
          const modules = modulesResult.data || [];
          const courses = coursesResult.data || [];

          const lessonIds = new Set(
            lessons.map((lesson) => lesson.id),
          );

          const lessonXpMap = new Map(
            lessons.map((lesson: any) => [
              lesson.id,
              safeNumber(lesson.xp_reward),
            ]),
          );

          const completedLessonIds = new Set<string>();
          const readLessonIds = new Set<string>();
          let totalStudySeconds = 0;

          activities.forEach((activity: any) => {
            if (activity.status !== "completed") return;

            totalStudySeconds += safeNumber(activity.duration_seconds);

            const lessonId = getActivityLessonId(activity);

            if (!lessonId || !lessonIds.has(lessonId)) return;

            completedLessonIds.add(lessonId);

            if (activity.activity_type === "reading") {
              readLessonIds.add(lessonId);
            }
          });

          const moduleMap = new Map(
            modules.map((module) => [module.id, module]),
          );

          const courseLessonCounts = new Map<string, number>();
          const completedCourseLessonCounts = new Map<string, number>();

          lessons.forEach((lesson: any) => {
            const module = moduleMap.get(lesson.module_id);

            if (!module) return;

            const courseId = module.course_id;

            courseLessonCounts.set(
              courseId,
              (courseLessonCounts.get(courseId) || 0) + 1,
            );

            if (completedLessonIds.has(lesson.id)) {
              completedCourseLessonCounts.set(
                courseId,
                (completedCourseLessonCounts.get(courseId) || 0) + 1,
              );
            }
          });

          let completedCourses = 0;

          courseLessonCounts.forEach((count, courseId) => {
            if (
              count > 0 &&
              completedCourseLessonCounts.get(courseId) === count
            ) {
              completedCourses += 1;
            }
          });

          const courseXP = [...completedLessonIds].reduce(
            (sum: number, lessonId: string) =>
              sum + (lessonXpMap.get(lessonId) || 0),
            0,
          );

          setCourseStats({
            completedLessons: completedLessonIds.size,
            totalLessons: lessons.length,
            completedCourses,
            courseCount: courses.length,
            courseXP,
            totalStudySeconds,
          });

          // total_articles_read di profiles tidak pernah ditulis kode mana
          // pun, jadi angka "Artikel dibaca" yang benar berasal dari sini:
          // jumlah materi berbeda yang selesai dibaca (bukan jumlah sesi).
          setProfileStats((prev) => ({
            ...prev,
            totalArticlesRead: readLessonIds.size,
          }));
        } else {
          setCourseStats(emptyCourseStatistics);
        }
      } catch (error) {
        console.error("Gagal memuat statistik belajar:", error);

        if (active) {
          setErrorMessage(
            error instanceof Error &&
              error.message.includes("Sesi pengguna")
              ? error.message
              : "Statistik belum dapat dimuat. Silakan coba muat ulang halaman.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchAnalyticsData();

    return () => {
      active = false;
    };
  }, []);

  const accuracyRate = useMemo(() => {
    if (!examStats.answeredQuestions) return 0;

    return Math.round(
      (examStats.correctAnswers / examStats.answeredQuestions) * 100,
    );
  }, [examStats]);

  const insight = useMemo(
    () =>
      generateDetailedLearningInsight(
        categoryPerformance,
        accuracyRate,
        examStats.totalExams,
      ),
    [categoryPerformance, accuracyRate, examStats.totalExams],
  );

  const trendSummary = useMemo(() => {
    if (scoreTrend.length === 0) return null;
    const latest = scoreTrend[scoreTrend.length - 1];
    const previous =
      scoreTrend.length > 1 ? scoreTrend[scoreTrend.length - 2] : null;
    const delta = previous ? latest.skor - previous.skor : 0;
    return { latest, delta, count: scoreTrend.length };
  }, [scoreTrend]);

  if (loading) return <PageSkeleton />;

  if (errorMessage) {
    return (
      <div className="relative isolate space-y-6">
        <StatsStyles />
        <AmbientBackground />
        <PageHeader
          title="Statistik Belajar"
          description="Laporan perkembangan aktivitas dan hasil belajarmu di GradeUp."
        />
        <EmptyState
          title="Statistik belum tersedia"
          description={errorMessage}
        />
      </div>
    );
  }

  const hasExamData = examStats.totalExams > 0;

  const courseProgress = courseStats.totalLessons
    ? Math.min(
        100,
        Math.round(
          (courseStats.completedLessons / courseStats.totalLessons) * 100,
        ),
      )
    : 0;

  return (
    <div className="relative isolate mx-auto w-full max-w-[1600px] space-y-6 pb-10">
      <StatsStyles />
      <AmbientBackground />

      <div className="gu-reveal">
        <PageHeader
          title="Statistik Belajar"
          description="Pantau perkembangan akademik, aktivitas kursus, dan pencapaianmu di GradeUp."
        />
      </div>

      {/* GAMIFIKASI */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card
          className={`group relative overflow-hidden bg-gradient-to-br from-emerald-500/15 via-white/80 to-white/80 dark:from-emerald-500/15 dark:via-slate-900/70 dark:to-slate-900/70 ${glassCard}`}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/25 blur-3xl dark:bg-emerald-500/15"
          />
          <CardContent className="relative flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-emerald-500/15 p-3 text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400">
              <Zap className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">
                Total XP
              </p>
              <p className="text-2xl font-black tabular-nums text-foreground">
                {profileStats.totalXP.toLocaleString("id-ID")}
              </p>
              <p className="text-xs text-muted-foreground">
                Akumulasi XP saat ini
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={`relative overflow-hidden ${glassCard}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-violet-400/15 blur-3xl"
          />
          <CardContent className="relative flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-violet-500/10 p-3 text-violet-600 ring-1 ring-inset ring-violet-500/15 dark:text-violet-400">
              <Trophy className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">
                Level Saat Ini
              </p>
              <p className="text-2xl font-black text-foreground">
                Level {profileStats.level}
              </p>
              <p className="text-xs text-muted-foreground">
                Berdasarkan level profil GradeUp
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={`relative overflow-hidden ${glassCard}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-400/15 blur-3xl"
          />
          <CardContent className="relative flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-amber-500/10 p-3 text-amber-600 ring-1 ring-inset ring-amber-500/15 dark:text-amber-400">
              <Medal className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">
                XP dari Kursus
              </p>
              <p className="text-2xl font-black text-foreground">
                {courseStats.courseXP.toLocaleString("id-ID")}
              </p>
              <p className="text-xs text-muted-foreground">
                XP penyelesaian materi yang tercatat
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* RINGKASAN UJIAN */}
      <section className="space-y-3">
        <SectionHeading icon={<BarChart3 className="h-4 w-4" />}>
          Ringkasan Akademik
        </SectionHeading>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Rata-rata Nilai"
            value={`${examStats.averageScore}%`}
            icon={Target}
            hint="Rata-rata ujian yang dijawab"
          />
          <StatCard
            label="Nilai Tertinggi"
            value={`${examStats.highestScore}%`}
            icon={TrendingUp}
            hint="Pencapaian terbaik"
          />
          <StatCard
            label="Ujian Lulus"
            value={
              examStats.scoredExams === 0
                ? "0"
                : `${examStats.passCount}/${examStats.scoredExams}`
            }
            icon={CheckCircle2}
            hint={`${examStats.passRate}% lulus dari ${examStats.scoredExams} ujian yang dijawab`}
          />
          <StatCard
            label="Akurasi Jawaban"
            value={`${accuracyRate}%`}
            icon={Target}
            hint="Dari soal yang sudah dijawab"
          />
        </div>
      </section>

      {/* ANALISIS SOAL */}
      <Card className={`overflow-hidden ${glassCardStatic}`}>
        <CardHeader className={cardHeaderTone}>
          <CardTitle className="flex items-center gap-2 text-base font-extrabold">
            <BrainCircuit className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Analisis Pengerjaan Soal
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-6">
          {[
            {
              label: "Total Soal",
              value: examStats.totalQuestions,
              icon: BookOpen,
              color: "text-foreground",
              bg: "bg-muted",
            },
            {
              label: "Jawaban Benar",
              value: examStats.correctAnswers,
              icon: CheckCircle2,
              color: "text-emerald-600 dark:text-emerald-400",
              bg: "bg-emerald-500/10",
            },
            {
              label: "Jawaban Salah",
              value: examStats.wrongAnswers,
              icon: XCircle,
              color: "text-rose-600 dark:text-rose-400",
              bg: "bg-rose-500/10",
            },
            {
              label: "Belum Dijawab",
              value: examStats.unansweredQuestions,
              icon: CircleHelp,
              color: "text-amber-600 dark:text-amber-400",
              bg: "bg-amber-500/10",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-emerald-900/10 bg-white/70 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-400/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-emerald-400/10 dark:bg-slate-900/60 dark:hover:border-emerald-500/30 sm:p-4"
            >
              <div
                className={`mb-3 inline-flex rounded-xl p-2 ${item.bg} ${item.color}`}
              >
                <item.icon className="h-4 w-4" />
              </div>
              <p className="text-xl font-black tabular-nums text-foreground sm:text-2xl">
                {item.value.toLocaleString("id-ID")}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {item.label}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* PROGRES KURSUS */}
      <Card className={`overflow-hidden ${glassCardStatic}`}>
        <CardHeader className={cardHeaderTone}>
          <CardTitle className="flex items-center gap-2 text-base font-extrabold">
            <GraduationCap className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Aktivitas Pembelajaran Kursus
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className={`${innerTile} p-3`}>
              <p className="text-xl font-black text-foreground">
                {courseStats.courseCount}
              </p>
              <p className="text-xs text-muted-foreground">
                Kursus tersedia
              </p>
            </div>
            <div className={`${innerTile} p-3`}>
              <p className="text-xl font-black text-foreground">
                {courseStats.completedLessons}
              </p>
              <p className="text-xs text-muted-foreground">
                Materi selesai
              </p>
            </div>
            <div className={`${innerTile} p-3`}>
              <p className="text-xl font-black text-foreground">
                {courseStats.totalLessons}
              </p>
              <p className="text-xs text-muted-foreground">
                Total materi
              </p>
            </div>
            <div className={`${innerTile} p-3`}>
              <p className="text-xl font-black text-foreground">
                {courseStats.completedCourses}
              </p>
              <p className="text-xs text-muted-foreground">
                Kursus tuntas
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-foreground">
                Penyelesaian materi
              </span>
              <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {courseProgress}%
              </span>
            </div>
            <Progress value={courseProgress} className="h-3" />
            <p className="text-xs text-muted-foreground">
              Berdasarkan seluruh materi yang terdaftar di GradeUp.
            </p>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-3 dark:border-emerald-400/10 dark:bg-emerald-500/5">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Statistik ini menghitung penyelesaian materi kursus.
              Aktivitas membaca artikel ditampilkan terpisah di bawah.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* AKTIVITAS TAMBAHAN */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card className={glassCard}>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-sky-500/10 p-3 text-sky-600 ring-1 ring-inset ring-sky-500/15 dark:text-sky-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-black text-foreground">
                {profileStats.totalArticlesRead.toLocaleString("id-ID")}
              </p>
              <p className="text-sm font-semibold text-foreground">
                Artikel dibaca
              </p>
              <p className="text-xs text-muted-foreground">
                Materi berbeda yang selesai dibaca
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-amber-500/10 p-3 text-amber-600 ring-1 ring-inset ring-amber-500/15 dark:text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-black text-foreground">
                {examStats.passCount}
              </p>
              <p className="text-sm font-semibold text-foreground">
                Ujian lulus
              </p>
              <p className="text-xs text-muted-foreground">
                Berdasarkan hasil ujian yang telah selesai
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-teal-500/10 p-3 text-teal-600 ring-1 ring-inset ring-teal-500/15 dark:text-teal-400">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-black text-foreground">
                {formatDuration(courseStats.totalStudySeconds)}
              </p>
              <p className="text-sm font-semibold text-foreground">
                Total Waktu Belajar
              </p>
              <p className="text-xs text-muted-foreground">
                Akumulasi durasi belajar yang tercatat
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* INSIGHT */}
      <Card className="relative isolate overflow-hidden rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-100/80 via-white/80 to-teal-50/70 shadow-[0_24px_60px_-34px_rgba(15,118,110,0.45)] backdrop-blur-sm dark:border-emerald-500/20 dark:from-emerald-500/10 dark:via-slate-900/70 dark:to-teal-900/20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div className="gu-drift absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-400/30 blur-3xl dark:bg-emerald-500/15" />
          <div className="gu-drift-rev absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-teal-300/30 blur-3xl dark:bg-teal-600/15" />
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full border border-emerald-400/30 dark:border-emerald-400/10" />
        </div>

        <CardContent className="space-y-5 p-4 sm:p-6">
          <div className="flex items-start gap-4">
            <div className="shrink-0 rounded-2xl bg-emerald-500/15 p-3 text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400">
              <BrainCircuit className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-foreground">
                  {insight.title}
                </h3>
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                >
                  <Sparkles className="mr-1 h-3 w-3" />
                  Analisis Otomatis
                </Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {insight.description}
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-emerald-900/10 bg-white/60 p-4 dark:border-emerald-400/10 dark:bg-slate-900/50">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              <Lightbulb className="h-4 w-4" />
              Rekomendasi Belajar
            </h4>
            <ul className="space-y-3">
              {insight.actionPlan.map((action, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 text-sm text-foreground/90"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{action}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* PETA PENGUASAAN */}
      <Card className={`overflow-hidden ${glassCardStatic}`}>
        <CardHeader className={cardHeaderTone}>
          <CardTitle className="flex items-center gap-2 text-base font-extrabold">
            <Award className="h-5 w-5 text-emerald-500" />
            Peta Penguasaan Kategori Ujian
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          {categoryPerformance.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Belum ada data penguasaan kategori ujian.
            </p>
          ) : (
            categoryPerformance.map((item) => (
              <div
                key={item.kategori}
                className={`space-y-3 p-4 transition-all duration-300 hover:border-emerald-400/50 motion-reduce:transition-none ${innerTile}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-foreground">
                      {item.kategori}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.ujian} ujian · {item.benar} benar · {item.salah} salah
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-xl font-black ${getScoreColor(item.skor)}`}
                    >
                      {item.skor}%
                    </p>
                    <Badge variant="outline" className="text-[10px]">
                      {getScoreLabel(item.skor)}
                    </Badge>
                  </div>
                </div>
                <Progress value={item.skor} className="h-2.5" />
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* GRAFIK */}
      {hasExamData ? (
        <>
          <div className="min-w-0 overflow-hidden rounded-2xl shadow-[0_16px_44px_-30px_rgba(15,118,110,0.4)] ring-1 ring-emerald-900/5 dark:ring-emerald-400/10">
            <ChartCard
              title="Perkembangan Nilai Ujian"
              description="Skor setiap ujian yang telah diselesaikan — sentuh titik untuk melihat paketnya"
              height={372}
            >
              <div className="flex h-full flex-col">
                {trendSummary && (
                  <div className="mb-3 grid grid-cols-3 gap-2 sm:gap-3">
                    <div className="rounded-xl border border-emerald-900/10 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-400/10 dark:bg-emerald-500/10">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Rata-rata
                      </p>
                      <p className="mt-0.5 text-lg font-black tabular-nums leading-none text-foreground sm:text-xl">
                        {examStats.averageScore}
                        <span className="text-xs font-bold text-muted-foreground">
                          /100
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-900/10 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-400/10 dark:bg-emerald-500/10">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Tertinggi
                      </p>
                      <p className="mt-0.5 text-lg font-black tabular-nums leading-none text-foreground sm:text-xl">
                        {examStats.highestScore}
                        <span className="text-xs font-bold text-muted-foreground">
                          /100
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-900/10 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-400/10 dark:bg-emerald-500/10">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Ujian terakhir
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-lg font-black tabular-nums leading-none text-foreground sm:text-xl">
                        {trendSummary.latest.skor}
                        {trendSummary.count > 1 && (
                          <span
                            className={`inline-flex items-center gap-0.5 text-xs font-bold ${
                              trendSummary.delta > 0
                                ? "text-emerald-700 dark:text-emerald-400"
                                : trendSummary.delta < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {trendSummary.delta > 0 ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : trendSummary.delta < 0 ? (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            ) : (
                              <Minus className="h-3.5 w-3.5" />
                            )}
                            {trendSummary.delta > 0 ? "+" : ""}
                            {trendSummary.delta}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                <div className="min-h-0 flex-1 rounded-2xl border border-emerald-100 bg-gradient-to-b from-emerald-50/80 via-white to-teal-50/50 px-1 pt-2 dark:border-emerald-900/40 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={scoreTrend}
                      margin={{ top: 14, right: 14, left: 0, bottom: 2 }}
                    >
                      <defs>
                        <linearGradient
                          id="gradeUpScoreFill"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.32}
                          />
                          <stop
                            offset="55%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.12}
                          />
                          <stop
                            offset="100%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.01}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid {...chartGridProps} />
                      <XAxis
                        dataKey="tanggal"
                        {...axisProps}
                        interval="preserveStartEnd"
                        minTickGap={30}
                      />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        width={38}
                        tickFormatter={(value: number) => `${value}`}
                        {...axisProps}
                      />
                      <Tooltip
                        content={<ScoreTrendTooltip />}
                        cursor={{
                          stroke: CHART_COLORS.primary,
                          strokeOpacity: 0.35,
                          strokeDasharray: "4 4",
                        }}
                      />
                      {examStats.scoredExams > 1 && (
                        <ReferenceLine
                          y={examStats.averageScore}
                          stroke="#D97706"
                          strokeDasharray="6 5"
                          strokeOpacity={0.75}
                          label={{
                            value: `Rata-rata ${examStats.averageScore}`,
                            position: "insideTopRight",
                            fill: "#B45309",
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="skor"
                        name="Skor"
                        stroke={CHART_COLORS.primary}
                        strokeWidth={2.75}
                        fill="url(#gradeUpScoreFill)"
                        dot={{
                          r: 3.5,
                          fill: CHART_COLORS.secondary,
                          strokeWidth: 2,
                          stroke: "hsl(var(--card))",
                        }}
                        activeDot={{
                          r: 6,
                          fill: CHART_COLORS.primary,
                          strokeWidth: 2.5,
                          stroke: "hsl(var(--card))",
                        }}
                        animationDuration={650}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-5 rounded-full bg-teal-700 dark:bg-emerald-400" />
                    Skor per ujian
                  </span>
                  {examStats.scoredExams > 1 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0 w-5 border-t-2 border-dashed border-amber-600/80" />
                      Garis rata-rata
                    </span>
                  )}
                  <span>{trendSummary?.count ?? 0} ujian tercatat</span>
                </p>
              </div>
            </ChartCard>
          </div>

          <div className="grid min-w-0 gap-5 xl:grid-cols-2">
            <div className="min-w-0 overflow-hidden rounded-2xl shadow-[0_16px_44px_-30px_rgba(15,118,110,0.4)] ring-1 ring-emerald-900/5 dark:ring-emerald-400/10">
              <ChartCard
                title="Perbandingan Skor per Kategori"
                description="Rata-rata nilai pada setiap kategori ujian"
                height={300}
              >
                <div className="h-full rounded-2xl border border-emerald-100 bg-gradient-to-b from-emerald-50/70 via-white to-teal-50/40 px-1 pt-2 dark:border-emerald-900/40 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={categoryPerformance}
                      margin={{ top: 12, right: 12, left: 0, bottom: 2 }}
                    >
                      <defs>
                        <linearGradient
                          id="gradeUpCategoryBar"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.95}
                          />
                          <stop
                            offset="100%"
                            stopColor={CHART_COLORS.primary}
                            stopOpacity={0.9}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid {...chartGridProps} />
                      <XAxis
                        dataKey="kategori"
                        {...axisProps}
                        interval="preserveStartEnd"
                        minTickGap={18}
                        tickFormatter={(value: string) =>
                          value.length > 18
                            ? `${value.slice(0, 17)}…`
                            : value
                        }
                      />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        width={38}
                        {...axisProps}
                      />
                      <Tooltip
                        content={<CategoryTooltip />}
                        cursor={chartTooltipStyle.cursor}
                      />
                      <Bar
                        dataKey="skor"
                        name="Rata-rata skor"
                        radius={[9, 9, 3, 3]}
                        fill="url(#gradeUpCategoryBar)"
                        background={{
                          fill: "hsl(var(--muted))",
                          opacity: 0.35,
                          radius: 9,
                        } as any}
                        maxBarSize={46}
                        animationDuration={650}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl shadow-[0_16px_44px_-30px_rgba(15,118,110,0.4)] ring-1 ring-emerald-900/5 dark:ring-emerald-400/10">
              <ChartCard
                title="Distribusi Jawaban"
                description="Perbandingan jawaban benar, salah, dan belum dijawab"
                height={300}
              >
                <div className="relative h-full rounded-2xl border border-emerald-100 bg-gradient-to-b from-emerald-50/70 via-white to-teal-50/40 dark:border-emerald-900/40 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                      <Pie
                        data={answerBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="58%"
                        outerRadius="82%"
                        paddingAngle={3}
                        cornerRadius={6}
                        stroke="hsl(var(--card))"
                        strokeWidth={2}
                        animationDuration={650}
                      >
                        {answerBreakdown.map((_, index) => (
                          <Cell
                            key={index}
                            fill={pieColors[index % pieColors.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<AnswerTooltip />} />
                      <Legend
                        iconType="circle"
                        iconSize={9}
                        wrapperStyle={{ fontSize: 12, paddingTop: 4 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[calc(50%-26px)] flex -translate-y-1/2 flex-col items-center"
                  >
                    <span className="text-2xl font-black tabular-nums leading-none text-foreground">
                      {accuracyRate}%
                    </span>
                    <span className="mt-1 text-[11px] font-semibold text-muted-foreground">
                      jawaban benar
                    </span>
                  </div>
                </div>
              </ChartCard>
            </div>
          </div>
        </>
      ) : (
        <Card className="rounded-2xl border-dashed border-emerald-500/30 bg-white/60 backdrop-blur-sm dark:bg-slate-900/50">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <div className="rounded-2xl bg-emerald-500/10 p-4 text-emerald-600 dark:text-emerald-400">
              <BarChart3 className="h-7 w-7" />
            </div>
            <h3 className="font-bold text-foreground">
              Grafik ujian belum tersedia
            </h3>
            <p className="max-w-md text-sm text-muted-foreground">
              Setelah menyelesaikan ujian, grafik perkembangan nilai dan
              distribusi jawaban akan muncul di bagian ini.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
