import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  MessageSquareText,
  MinusCircle,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/shared/states";
import { formatDate } from "@/utils/format";
import { CHART_COLORS } from "@/constants";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { QuestionText } from "@/components/shared/question-text";
import { QuestionImage } from "@/components/shared/question-image";
import { checkAndUnlockAchievements } from "@/services/achievement.service";
import { pesanErrorSiswa } from "@/lib/pesan-error";

interface QuestionItem {
  id: string;
  text: string;
  image_url: string | null;
  image_alt: string | null;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ResultData {
  id: string;
  examId: string;
  examTitle: string;
  date: string;
  score: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  durationUsed: number;
  passed: boolean;
  userAnswers: Record<string, number>;
  answersExpired: boolean;
}

// =====================================================
// DESIGN TOKENS (tampilan saja, tidak terkait logika)
// =====================================================

// Permukaan ops bersama batch1-2: kartu terang lega, satu aksen hijau.
const GLASS = "gu-ops-card";


function PageDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute inset-0" />
    </div>
  );
}

// Mengubah kunci jawaban menjadi indeks pilihan.
// Mendukung format angka (0, 1, 2), huruf (A, B, C), dan angka string.
const getCorrectIndex = (answer: unknown): number => {
  if (typeof answer === "number" && Number.isInteger(answer)) {
    return answer >= 0 ? answer : 0;
  }

  if (typeof answer === "string") {
    const normalized = answer.trim().toUpperCase();

    if (/^[A-Z]$/.test(normalized)) {
      return normalized.charCodeAt(0) - 65;
    }

    const parsed = Number(normalized);
    if (Number.isInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return 0;
};

const parseOptions = (options: unknown): string[] => {
  let parsedOptions = options;

  if (typeof options === "string") {
    try {
      parsedOptions = JSON.parse(options);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsedOptions)) return [];

  return parsedOptions.map((option: any) => {
    if (typeof option === "object" && option !== null) {
      return String(option.text ?? option.label ?? option.value ?? "");
    }

    return String(option);
  });
};

const parseUserAnswers = (answers: unknown): Record<string, number> => {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return {};
  }

  const parsed: Record<string, number> = {};

  Object.entries(answers as Record<string, unknown>).forEach(([id, value]) => {
    if (typeof value === "number" && Number.isInteger(value)) {
      parsed[id] = value;
    } else if (typeof value === "string") {
      const normalized = value.trim().toUpperCase();

      if (/^[A-Z]$/.test(normalized)) {
        parsed[id] = normalized.charCodeAt(0) - 65;
      } else {
        const numericValue = Number(normalized);
        if (Number.isInteger(numericValue)) {
          parsed[id] = numericValue;
        }
      }
    }
  });

  return parsed;
};

export default function ResultDetailPage() {
  const { resultId } = useParams<{ resultId: string }>();

  const [result, setResult] = useState<ResultData | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    if (!resultId) {
      setError("ID hasil ujian tidak ditemukan.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Ambil data hasil ujian milik pengguna yang sedang login.
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw new Error(authError.message);
      if (!user) throw new Error("Silakan login kembali.");

      const { data: attempt, error: attemptError } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("id", resultId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (attemptError) throw new Error(attemptError.message);
      if (!attempt) throw new Error("Data hasil ujian tidak ditemukan.");

      const examId = attempt.exam_package_id || attempt.exam_id;

      // 2. Ambil informasi paket ujian.
      let examTitle = "Paket Ujian";
      let passingScore = 60;

      if (examId) {
        const { data: examPackage, error: packageError } = await supabase
          .from("exam_packages")
          .select("title, passing_score")
          .eq("id", examId)
          .maybeSingle();

        if (packageError) throw new Error(packageError.message);

        if (examPackage) {
          examTitle = examPackage.title || examTitle;
          passingScore = examPackage.passing_score ?? 60;
        }
      }

      // 3. Deteksi apakah detail jawaban sudah dihapus oleh cron.
      // Cron mengubah kolom answers menjadi NULL setelah 6 bulan.
      const answersExpired = attempt.answers === null;

      let userAnswers = parseUserAnswers(attempt.answers);


      // 4. Ambil soal dan pembahasan melalui RPC yang aman.
      let questionList: QuestionItem[] = [];

      if (!answersExpired && examId) {
        const { data: reviewData, error: reviewError } =
          await supabase.rpc("get_exam_attempt_review", {
            p_attempt_id: resultId,
          });

        if (reviewError) throw new Error(reviewError.message);

        if (reviewData && Array.isArray(reviewData)) {
          const reviewAnswers: Record<string, unknown> = {};

          questionList = reviewData.map((question: any) => {
            const id = String(question.question_id);

            if (question.user_answer !== null) {
              reviewAnswers[id] = question.user_answer;
            }

            let rawText = question.question_text || "Pertanyaan";

            if (typeof rawText === "object" && rawText !== null) {
              rawText =
                rawText.text ||
                rawText.question ||
                JSON.stringify(rawText);
            }

            let rawExplanation =
              question.explanation || "Belum ada pembahasan.";

            if (
              typeof rawExplanation === "object" &&
              rawExplanation !== null
            ) {
              rawExplanation =
                rawExplanation.text || JSON.stringify(rawExplanation);
            }

            return {
              id,
              text: String(rawText),
              image_url:
                typeof question.image_url === "string"
                  ? question.image_url
                  : null,
              image_alt:
                typeof question.image_alt === "string"
                  ? question.image_alt
                  : null,
              options: parseOptions(question.options),
              correctIndex: getCorrectIndex(question.correct_answer),
              explanation: String(rawExplanation),
            };
          });

          // Gunakan jawaban dari RPC agar format lama dan baru didukung.
          const rpcUserAnswers = parseUserAnswers(reviewAnswers);

          Object.keys(userAnswers).forEach((key) => {
            delete userAnswers[key];
          });

          Object.assign(userAnswers, rpcUserAnswers);
        }
      }

      setQuestions(questionList);


      // 5. Gunakan statistik yang tersimpan di database.
      // Statistik ini tetap tersedia meskipun answers sudah NULL.
      const totalQuestions =
        Number(attempt.total_questions) || questionList.length || 0;

      const correct = Number(attempt.correct_count) || 0;

      // Skema GradeUp menggunakan wrong_count.
      // incorrect_count disediakan sebagai fallback untuk data lama.
      const incorrect =
        Number(attempt.wrong_count ?? attempt.incorrect_count) || 0;

      const unanswered = Math.max(
        0,
        totalQuestions - correct - incorrect
      );

      const score = Number(attempt.score) || 0;

      const durationUsed = Math.ceil(
        (Number(attempt.duration_seconds) || 0) / 60
      );

      setResult({
        id: String(attempt.id),
        examId: examId ? String(examId) : "",
        examTitle,
        date: attempt.created_at || new Date().toISOString(),
        score,
        correct,
        incorrect,
        unanswered,
        durationUsed,
        passed:
          attempt.is_passed !== null && attempt.is_passed !== undefined
            ? Boolean(attempt.is_passed)
            : score >= passingScore,
        userAnswers,
        answersExpired,
      });

      // 6. Pemicu otomatis pencapaian.
      if (attempt.user_id) {
        checkAndUnlockAchievements();
      }
    } catch (err: any) {
      setError(pesanErrorSiswa(err, "Gagal memuat rincian hasil."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [resultId]);

  if (loading) return <PageSkeleton />;

  if (error || !result) {
    return (
      <ErrorState
        message={error || "Hasil tidak ditemukan"}
        onRetry={fetchData}
      />
    );
  }

  const secondaryColor = CHART_COLORS?.secondary || "#10b981";
  const dangerColor = CHART_COLORS?.danger || "#ef4444";
  const mutedColor = CHART_COLORS?.muted || "#6b7280";

  const rawPie = [
    { name: "Benar", value: result.correct, color: secondaryColor },
    { name: "Salah", value: result.incorrect, color: dangerColor },
    { name: "Kosong", value: result.unanswered, color: mutedColor },
  ].filter((item) => item.value > 0);

  const pieData =
    rawPie.length > 0
      ? rawPie
      : [{ name: "Kosong", value: 1, color: mutedColor }];

  return (
    <div className="relative isolate">
      <PageDecor />

      <div className="relative space-y-6 pb-8">
        <Link
          to="/dashboard/results"
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-900/10 bg-white px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-emerald-50 dark:border-white/10 dark:bg-slate-900 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:border-emerald-400/10 dark:bg-slate-900/50 motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Hasil Belajar
        </Link>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* RINGKASAN SKOR */}
          <Card
            className={cn(
              "relative overflow-hidden lg:sticky lg:top-24 lg:col-span-1 lg:self-start",
              GLASS
            )}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            >
              <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500" />
            </div>

            <CardContent className="relative flex flex-col items-center p-6 pt-6 text-center">
              <div className="relative h-56 w-56">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-full bg-emerald-50 dark:bg-emerald-500/10"
                />

                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      innerRadius={76}
                      outerRadius={102}
                      paddingAngle={3}
                      cornerRadius={6}
                      stroke="hsl(var(--card))"
                      strokeWidth={2}
                      animationDuration={650}
                      startAngle={90}
                      endAngle={-270}
                    >
                      {pieData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.color}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                    Skor
                  </span>
                  <span className="gu-metric-value text-6xl tabular-nums leading-none">
                    {result.score}
                  </span>
                  <span className="mt-1 text-xs font-semibold text-muted-foreground">
                    dari 100
                  </span>
                </div>
              </div>

              <h1 className="mt-5 text-xl font-extrabold leading-snug">
                {result.examTitle}
              </h1>

              <p className="mt-1 text-sm text-muted-foreground">
                {formatDate(result.date)}
              </p>

              <div className="mt-3">
                {result.passed ? (
                  <Badge variant="success" className="px-4 py-1.5 text-sm font-bold">Lulus</Badge>
                ) : (
                  <Badge variant="danger" className="px-4 py-1.5 text-sm font-bold">Belum lulus</Badge>
                )}
              </div>

              <dl className="mt-6 grid w-full grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl border border-emerald-500/15 bg-emerald-50 p-4 dark:bg-emerald-500/10">
                  <dt className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />Benar</dt>
                  <dd className="gu-metric-value mt-1.5 text-3xl tabular-nums text-emerald-600 dark:text-emerald-300">
                    {result.correct}
                  </dd>
                </div>

                <div className="rounded-2xl border border-red-500/15 bg-red-50 p-4 dark:bg-red-500/10">
                  <dt className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-wide text-red-600 dark:text-red-300"><XCircle className="h-3.5 w-3.5" />Salah</dt>
                  <dd className="gu-metric-value mt-1.5 text-3xl tabular-nums text-red-500 dark:text-red-300">
                    {result.incorrect}
                  </dd>
                </div>

                <div className="rounded-2xl border border-emerald-900/[0.07] bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-800/60">
                  <dt className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-wide text-muted-foreground"><MinusCircle className="h-3.5 w-3.5" />Kosong</dt>
                  <dd className="gu-metric-value mt-1.5 text-3xl tabular-nums">
                    {result.unanswered}
                  </dd>
                </div>
              </dl>

              <div aria-hidden="true" className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="bg-emerald-500" style={{ width: `${(result.correct / Math.max(1, result.correct + result.incorrect + result.unanswered)) * 100}%` }} />
                <div className="bg-red-400" style={{ width: `${(result.incorrect / Math.max(1, result.correct + result.incorrect + result.unanswered)) * 100}%` }} />
                <div className="bg-slate-300 dark:bg-slate-600" style={{ width: `${(result.unanswered / Math.max(1, result.correct + result.incorrect + result.unanswered)) * 100}%` }} />
              </div>

              <div className="mt-6 grid w-full gap-2.5">
                <Link to="/dashboard/exams" className="inline-flex min-h-12 items-center justify-center rounded-full bg-emerald-600 px-6 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 motion-reduce:transition-none">
                  Latihan Paket Berikutnya
                </Link>
                <Link to="/dashboard/results" className="inline-flex min-h-11 items-center justify-center rounded-full border border-emerald-900/10 bg-white px-6 text-sm font-bold text-foreground transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:border-white/10 dark:bg-slate-900 dark:hover:bg-slate-800 motion-reduce:transition-none">
                  Lihat Hasil Belajar
                </Link>
              </div>

              <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/[0.08] px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Waktu terpakai {result.durationUsed} menit
              </p>
            </CardContent>
          </Card>

          {/* DETAIL JAWABAN DAN PEMBAHASAN */}
          <div className="space-y-4 lg:col-span-2">
            {result.answersExpired ? (
              <Card className="gu-ops-card relative overflow-hidden bg-emerald-50/60 dark:bg-emerald-950/20">
                <CardContent className="relative flex flex-col items-center px-6 py-12 text-center">
                  <div className="gu-icon-chip mb-4 h-14 w-14">
                    <Info className="h-7 w-7" />
                  </div>

                  <h2 className="text-lg font-bold text-foreground">
                    Detail Evaluasi Tidak Tersedia
                  </h2>

                  <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
                    Detail jawaban dan pembahasan sudah melewati masa
                    penyimpanan. Nilai dan hasil ujian tetap tersimpan
                    dalam riwayat belajar Anda.
                  </p>

                  <Badge variant="outline" className="mt-5">
                    Riwayat nilai tetap tersimpan
                  </Badge>
                </CardContent>
              </Card>
            ) : (
              <Tabs defaultValue="review" className="w-full">
                <TabsList className="grid h-auto w-full grid-cols-2 rounded-full border border-emerald-900/10 bg-white p-1.5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                  <TabsTrigger value="review" className="rounded-full py-2.5 text-sm font-bold data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm">
                    Tinjauan Jawaban
                  </TabsTrigger>

                  <TabsTrigger value="discussion" className="rounded-full py-2.5 text-sm font-bold data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm">
                    <MessageSquareText className="mr-1 inline h-4 w-4" />
                    Pembahasan
                  </TabsTrigger>
                </TabsList>

                {/* TAB TINJAUAN JAWABAN */}
                <TabsContent value="review" className="space-y-4">
                  {questions.length === 0 && (
                    <EmptyState title="Tinjauan soal belum tersedia" />
                  )}

                  {questions.map((question, index) => {
                    const chosen =
                      result.userAnswers[question.id] ?? null;

                    const status =
                      chosen === null
                        ? "blank"
                        : chosen === question.correctIndex
                        ? "correct"
                        : "wrong";

                    return (
                      <Card
                        key={question.id || index}
                        className={cn(
                          "relative overflow-hidden transition-colors hover:border-emerald-500/30 motion-reduce:transition-none",
                          GLASS
                        )}
                      >
                        <div
                          aria-hidden="true"
                          className={cn(
                            "absolute inset-y-0 left-0 w-1",
                            status === "correct"
                              ? "bg-emerald-500"
                              : status === "wrong"
                              ? "bg-red-500"
                              : "bg-slate-300 dark:bg-slate-600"
                          )}
                        />

                        <CardHeader className="flex-row items-start gap-3 space-y-0 pl-6">
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                              status === "correct"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : status === "wrong"
                                ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {index + 1}
                          </span>
                          <span className={cn("order-last ml-auto shrink-0 rounded-full px-3 py-1 text-xs font-extrabold", status === "correct" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : status === "wrong" ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>
                            {status === "correct" ? "Benar" : status === "wrong" ? "Salah" : "Kosong"}
                          </span>

                          <CardTitle className="flex-1 text-base font-semibold leading-relaxed">
                            <QuestionText text={question.text} />
                          </CardTitle>
                        </CardHeader>

                        <CardContent className="space-y-2 pl-6">
                          {question.image_url && (
                            <QuestionImage
                              src={question.image_url}
                              alt={question.image_alt}
                              className="mb-2"
                            />
                          )}
                          {(question.options || []).map((option, optionIndex) => {
                            const isCorrect =
                              optionIndex === question.correctIndex;
                            const isChosen = optionIndex === chosen;

                            return (
                              <div
                                key={optionIndex}
                                className={cn(
                                  "flex items-center gap-3 rounded-2xl border border-emerald-900/10 bg-white px-4 py-3 text-sm dark:border-white/10 dark:bg-slate-900",
                                  isCorrect &&
                                    "border-emerald-400/60 bg-emerald-50 dark:bg-emerald-500/10",
                                  isChosen &&
                                    !isCorrect &&
                                    "border-red-400/60 bg-red-50 dark:bg-red-500/10"
                                )}
                              >
                                <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold", isCorrect ? "bg-emerald-600 text-white" : isChosen ? "bg-red-500 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>
                                  {String.fromCharCode(65 + optionIndex)}
                                </span>

                                <QuestionText text={option} inline className="flex-1" />

                                {isCorrect && (
                                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="h-4 w-4" /> Kunci
                                  </span>
                                )}

                                {isChosen && !isCorrect && (
                                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-red-600 dark:text-red-300">
                                    <XCircle className="h-4 w-4" /> Jawabanmu
                                  </span>
                                )}
                              </div>
                            );
                          })}

                          {status === "blank" && (
                            <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                              <MinusCircle className="h-3.5 w-3.5" />
                              Tidak dijawab
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </TabsContent>

                {/* TAB PEMBAHASAN */}
                <TabsContent value="discussion" className="space-y-4">
                  {questions.length === 0 && (
                    <EmptyState title="Pembahasan belum tersedia" />
                  )}

                  {questions.map((question, index) => (
                    <Card
                      key={question.id || index}
                      className={cn(
                        "relative overflow-hidden transition-colors hover:border-emerald-500/30 motion-reduce:transition-none",
                        GLASS
                      )}
                    >
                      <CardHeader className="relative flex-row items-start gap-3 space-y-0 pb-3">
                        <span className="gu-icon-chip h-9 w-9 text-sm font-extrabold">
                          {index + 1}
                        </span>

                        <CardTitle className="text-base font-semibold leading-relaxed text-foreground">
                          <QuestionText text={question.text} />
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="relative space-y-4">
                        {question.image_url && (
                          <QuestionImage
                            src={question.image_url}
                            alt={question.image_alt}
                          />
                        )}

                        <div className="grid gap-2 sm:grid-cols-2">
                          {(question.options || []).map((option, optionIndex) => {
                            const isCorrect =
                              optionIndex === question.correctIndex;

                            return (
                              <div
                                key={optionIndex}
                                className={cn(
                                  "flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm transition-colors motion-reduce:transition-none",
                                  isCorrect
                                    ? "border-emerald-500/60 bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300"
                                    : "border-emerald-900/10 bg-white/40 text-muted-foreground dark:border-emerald-400/10 dark:bg-slate-950/30"
                                )}
                              >
                                <span className="font-bold">
                                  {String.fromCharCode(65 + optionIndex)}.
                                </span>

                                <QuestionText text={option} inline className="flex-1" />

                                {isCorrect && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="relative space-y-2 overflow-hidden rounded-[1.25rem] border border-emerald-500/30 bg-emerald-50/80 p-5 dark:bg-emerald-950/40">
                          <p className="relative flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            <MessageSquareText className="h-4 w-4" />
                            Pembahasan
                          </p>

                          <QuestionText
                            text={question.explanation}
                            className="relative text-[15px] font-normal leading-[1.8] text-foreground"
                          />

                          <div className="relative pt-1">
                            <Badge
                              variant="default"
                              className="rounded-full bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
                            >
                              Kunci Jawaban:{" "}
                              {String.fromCharCode(
                                65 + question.correctIndex
                              )}
                            </Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </TabsContent>
              </Tabs>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
