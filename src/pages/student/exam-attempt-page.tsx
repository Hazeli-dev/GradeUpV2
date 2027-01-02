
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flag,
  Send,
  Timer,
  Loader2,
  Zap,
  CircleHelp,
  AlertCircle,
  LayoutGrid,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { QuestionText } from "@/components/shared/question-text";
import { QuestionImage } from "@/components/shared/question-image";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/shared/states";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";

import { formatTimer } from "@/utils/format";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import {
  isQuestionAnswered,
  levelLabel,
  normalizeQuestionType,
  questionTypeLabel,
  type TkaAnswer,
  type TkaQuestion,
} from "@/utils/complex-questions";
import { pesanErrorSiswa } from "@/lib/pesan-error";

interface QuestionOption {
  id: string;
  text: string;
}

interface QuestionItem {
  id: string;
  category: string;
  question_text: string;
  image_url: string | null;
  image_alt: string | null;
  options: QuestionOption[];
  question_type: "pilihan_ganda" | "kompleks_benar_salah" | "kompleks_jawaban_ganda";
  level: number | null;
  indicator: string | null;
  statements: { id: string; text: string }[];
}

interface ExamPackage {
  id: string;
  title: string;
  category: string;
  duration: number;
  passing_score: number;
}

interface StartExamResponse {
  attempt_id: string;
  duration: number;
  started_at: string;
  expires_at: string;
  questions: QuestionItem[];
  saved_answers: Record<string, string | null>;
  resumed: boolean;
}

interface SubmitExamResponse {
  attempt_id: string;
  score: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  total_questions: number;
  is_passed: boolean;
  xp_earned: number;
}

/**
 * Jawaban lokal. Pilihan Ganda: indeks opsi (angka). Soal kompleks:
 * array string — Benar/Salah: ["Benar","Salah",""] ("" = belum dinilai),
 * Jawaban Ganda: ["A","C"] (id opsi yang dicentang).
 */
type LocalAnswers = Record<string, number | string[]>;
type ServerAnswers = Record<string, string | string[] | null>;


// Timer terisolasi: hitung mundur tiap detik hanya me-render lencana ini,
// bukan seluruh halaman soal.
function TimerBadge({ expiresAt }: { expiresAt: string | null }) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!expiresAt) return;
    const update = () =>
      setSecondsLeft(
        Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000))
      );
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const timeLow = (secondsLeft ?? 0) <= 60;
  const timeCritical = (secondsLeft ?? 0) <= 15;

  return (
    <div
      className={cn(
        "flex min-w-[118px] items-center justify-center gap-2 rounded-full border-2 px-4 py-2.5 font-mono text-lg font-extrabold tabular-nums transition-colors sm:min-w-[148px] sm:px-5",
        timeCritical
          ? "animate-pulse border-red-500/50 bg-red-500/15 text-red-600 dark:text-red-400"
          : timeLow
            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            : "border-emerald-900/10 bg-emerald-50 text-teal-800 dark:border-white/10 dark:bg-emerald-500/10 dark:text-emerald-200"
      )}
      role="timer"
      aria-label="Sisa waktu"
    >
      <Timer className="h-5 w-5" />
      {formatTimer(secondsLeft ?? 0)}
    </div>
  );
}

export default function ExamAttemptPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const attemptParam = searchParams.get("attempt");

  const [exam, setExam] = useState<ExamPackage | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<LocalAnswers>({});
  const [flagged, setFlagged] = useState<Set<string>>(new Set());

  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [finalScore, setFinalScore] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const [finalCorrect, setFinalCorrect] = useState(0);
  const [finalWrong, setFinalWrong] = useState(0);
  const [finalUnanswered, setFinalUnanswered] = useState(0);
  const [finalPassed, setFinalPassed] = useState(false);

  const submittingRef = useRef(false);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  // Jawaban lokal attempt -> jawaban mesin kompleks. PG disimpan
  // sebagai indeks angka; diubah ke id opsi ("A") karena penilai
  // menerima id opsi untuk PG dan array string untuk soal kompleks.
  const toTkaAnswer = (
    question: QuestionItem,
    local: number | string[] | undefined
  ): TkaAnswer => {
    if (local === undefined) return undefined;
    if (Array.isArray(local)) return local;
    return question.options[local]?.id;
  };

  // QuestionItem halaman attempt -> bentuk soal mesin kompleks.
  const toTkaQuestion = (question: QuestionItem): TkaQuestion => ({
    id: question.id,
    category: question.category,
    question_text: question.question_text,
    image_url: question.image_url,
    image_alt: question.image_alt,
    question_type: normalizeQuestionType(question.question_type),
    level: question.level,
    indicator: question.indicator,
    options: question.options,
    correct_answer: "",
    correct_answers: null,
    statements: question.statements,
    explanation: null,
  });

  // Mengubah pilihan lokal menjadi jawaban untuk server.
  // PG: id opsi (string). Kompleks: array jsonb bila lengkap, null
  // bila belum lengkap (server menghitungnya belum dijawab).
  const toServerAnswers = useCallback(
    (localAnswers: LocalAnswers): ServerAnswers => {
      const result: ServerAnswers = {};

      questions.forEach((question) => {
        const local = localAnswers[question.id];

        if (local === undefined) {
          result[question.id] = null;
          return;
        }

        if (Array.isArray(local)) {
          result[question.id] = isQuestionAnswered(
            toTkaQuestion(question),
            local
          )
            ? local
            : null;
          return;
        }

        if (!question.options[local]) {
          result[question.id] = null;
          return;
        }

        result[question.id] = question.options[local].id;
      });

      return result;
    },
    [questions]
  );

  // Memulihkan jawaban yang sebelumnya tersimpan.
  // PG: string id opsi -> indeks. Kompleks: array jsonb -> array string.
  const restoreLocalAnswers = useCallback(
    (
      questionList: QuestionItem[],
      savedAnswers: Record<string, string | string[] | null> | null
    ): LocalAnswers => {
      const restored: LocalAnswers = {};

      if (!savedAnswers) return restored;

      questionList.forEach((question) => {
        const saved = savedAnswers[question.id];

        if (!saved) return;

        if (Array.isArray(saved)) {
          const cleaned = saved.map((value) =>
            value === null || value === undefined ? "" : String(value)
          );
          if (cleaned.some((value) => value !== "")) {
            restored[question.id] = cleaned;
          }
          return;
        }

        const selectedIndex = question.options.findIndex(
          (option) => option.id.toUpperCase() === saved.toUpperCase()
        );

        if (selectedIndex >= 0) {
          restored[question.id] = selectedIndex;
        }
      });

      return restored;
    },
    []
  );

  // 1. Memulai atau melanjutkan sesi ujian.
  const fetchData = useCallback(async () => {
    if (!examId) {
      setError("ID ujian tidak ditemukan.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    setSubmitted(false);
    setSubmitting(false);
    submittingRef.current = false;

    setAttemptId(null);
    setQuestions([]);
    setAnswers({});
    setCurrent(0);
    setFlagged(new Set());
    setExpiresAt(null);
    setFinalPassed(false);

    saveQueueRef.current = Promise.resolve();

    try {
      const { data: examData, error: examError } = await supabase
        .from("exam_packages")
        .select("id, title, category, passing_score")
        .eq("id", examId)
        .single();

      if (examError) throw examError;
      if (!examData) throw new Error("Paket ujian tidak ditemukan.");

      // Refresh setelah submit: URL membawa penanda attempt.
      // Bila attempt itu sudah completed, tampilkan hasilnya lagi
      // dan JANGAN memulai attempt baru.
      if (attemptParam) {
        const { data: doneAttempt } = await supabase
          .from("exam_attempts")
          .select(
            "id, exam_id, status, score, correct_count, wrong_count, total_questions, is_passed, xp_earned"
          )
          .eq("id", attemptParam)
          .eq("exam_id", examId)
          .maybeSingle();

        if (doneAttempt && doneAttempt.status === "completed") {
          const total = Number(doneAttempt.total_questions) || 0;
          const correct = Number(doneAttempt.correct_count) || 0;
          const wrong = Number(doneAttempt.wrong_count) || 0;

          setExam({
            id: examData.id,
            title: examData.title,
            category: examData.category || "",
            duration: 30,
            passing_score: Number(examData.passing_score ?? 70),
          });
          setAttemptId(doneAttempt.id);
          setFinalScore(Number(doneAttempt.score) || 0);
          setFinalCorrect(correct);
          setFinalWrong(wrong);
          setFinalUnanswered(Math.max(0, total - correct - wrong));
          setEarnedXp(Number(doneAttempt.xp_earned) || 0);
          setFinalPassed(Boolean(doneAttempt.is_passed));
          setSubmitted(true);
          return;
        }
      }

      const { data: sessionData, error: sessionError } =
        await supabase.rpc("start_exam_secure", {
          p_exam_id: examId,
        });

      if (sessionError) throw sessionError;
      if (!sessionData) {
        throw new Error("Server tidak mengembalikan sesi ujian.");
      }

      const session = sessionData as unknown as StartExamResponse;

      if (
        !session.attempt_id ||
        !Array.isArray(session.questions) ||
        session.questions.length === 0
      ) {
        throw new Error("Data sesi ujian tidak lengkap.");
      }

      if (!session.expires_at) {
        throw new Error("Waktu kedaluwarsa ujian tidak tersedia.");
      }

      const expiryTimestamp = new Date(session.expires_at).getTime();

      if (Number.isNaN(expiryTimestamp)) {
        throw new Error("Format waktu ujian tidak valid.");
      }

      // Sesi yang sudah kedaluwarsa saat halaman dimuat tidak boleh
      // ditampilkan sebagai 00:00 lalu otomatis dikumpulkan kosong.
      // Coba lagi memulai sesi baru dengan waktu penuh; jawaban
      // tersimpan sesi lama dinilai server, bukan dibuang.
      if (expiryTimestamp <= Date.now()) {
        throw new Error(
          "Sesi ujian sebelumnya sudah kedaluwarsa. Coba lagi untuk memulai sesi baru dengan waktu penuh."
        );
      }

      const normalizedQuestions: QuestionItem[] = session.questions.map(
        (question) => {
          let parsedOptions: unknown = question.options;

          if (typeof parsedOptions === "string") {
            try {
              parsedOptions = JSON.parse(parsedOptions);
            } catch {
              parsedOptions = [];
            }
          }

          const options = Array.isArray(parsedOptions)
            ? parsedOptions
            : [];

          const rawImageUrl =
            typeof question.image_url === "string"
              ? question.image_url.trim()
              : "";

          const questionType = normalizeQuestionType(
            question.question_type
          );
          let parsedStatements: unknown = question.statements;
          if (typeof parsedStatements === "string") {
            try {
              parsedStatements = JSON.parse(parsedStatements);
            } catch {
              parsedStatements = [];
            }
          }
          const statements = Array.isArray(parsedStatements)
            ? parsedStatements.map((statement: any, index: number) => ({
                id: String(statement?.id ?? String(index + 1)),
                text: String(statement?.text ?? statement ?? ""),
              }))
            : [];

          return {
            id: String(question.id),
            category: String(question.category || ""),
            question_text: String(question.question_text || ""),
            image_url: rawImageUrl || null,
            image_alt:
              typeof question.image_alt === "string"
                ? question.image_alt
                : null,
            options: options.map((option: any, index: number) => ({
              id: String(
                option?.id || String.fromCharCode(65 + index)
              ).toUpperCase(),
              text: String(option?.text ?? option ?? ""),
            })),
            question_type: questionType,
            level:
              typeof question.level === "number" ? question.level : null,
            indicator:
              typeof question.indicator === "string"
                ? question.indicator
                : null,
            statements,
          };
        }
      );

      if (
        normalizedQuestions.some((question) => {
          if (!question.id || !question.question_text) return true;
          // Benar/Salah tidak memakai opsi A-D: yang wajib ada adalah
          // tepat 3 pernyataan. Jenis lain wajib punya pilihan.
          if (question.question_type === "kompleks_benar_salah") {
            return question.statements.length !== 3;
          }
          return question.options.length === 0;
        })
      ) {
        throw new Error("Terdapat data soal yang tidak valid.");
      }

      const restoredAnswers = restoreLocalAnswers(
        normalizedQuestions,
        session.saved_answers || {}
      );

      const normalizedExam: ExamPackage = {
        id: examData.id,
        title: examData.title,
        category: examData.category || "",
        duration: Number(session.duration) || 30,
        passing_score: Number(examData.passing_score ?? 70),
      };

      setExam(normalizedExam);
      setAttemptId(session.attempt_id);

      // Penanda attempt di URL agar refresh memulihkan sesi/hasil
      // yang sama, bukan membuat attempt baru.
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}?attempt=${session.attempt_id}`
      );
      setQuestions(normalizedQuestions);
      setAnswers(restoredAnswers);
      setExpiresAt(session.expires_at);


      if (session.resumed) {
        toast.info("Sesi ujian sebelumnya berhasil dipulihkan.");
      }
    } catch (err: unknown) {
      console.error("Fetch exam error:", err);

      setError(
        pesanErrorSiswa(err, "Gagal memuat ujian. Periksa koneksimu, lalu coba lagi.")
      );
    } finally {
      setLoading(false);
    }
  }, [examId, attemptParam, restoreLocalAnswers]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // 2. Antrean penyimpanan jawaban.
  const queueSaveProgress = useCallback(
    (localAnswers: LocalAnswers): Promise<void> => {
      if (!attemptId) {
        return Promise.reject(new Error("Sesi ujian belum tersedia."));
      }

      const serverAnswers = toServerAnswers(localAnswers);

      const task = saveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          const { error: saveError } = await supabase.rpc(
            "save_exam_session_progress_secure",
            {
              p_attempt_id: attemptId,
              p_answers: serverAnswers,
            }
          );

          if (saveError) throw saveError;
        });

      saveQueueRef.current = task;
      return task;
    },
    [attemptId, toServerAnswers]
  );

  // 3. Memilih jawaban.
  const handleAnswerSelect = useCallback(
    (questionId: string, selectedIndex: number) => {
      const nextAnswers = {
        ...answers,
        [questionId]: selectedIndex,
      };

      setAnswers(nextAnswers);

      void queueSaveProgress(nextAnswers).catch((saveError: unknown) => {
        console.error("Save progress error:", saveError);
        toast.error("Jawaban belum berhasil tersimpan. Silakan coba lagi.");
      });
    },
    [answers, queueSaveProgress]
  );

  // 3b. Memilih jawaban soal kompleks (bisa diubah sampai dikumpulkan).
  const handleComplexAnswer = useCallback(
    (questionId: string, value: string[]) => {
      const nextAnswers = {
        ...answers,
        [questionId]: value,
      };

      setAnswers(nextAnswers);

      void queueSaveProgress(nextAnswers).catch((saveError: unknown) => {
        console.error("Save progress error:", saveError);
        toast.error("Jawaban belum berhasil tersimpan. Silakan coba lagi.");
      });
    },
    [answers, queueSaveProgress]
  );

  // 4. Mengumpulkan ujian.
  const submit = useCallback(
    async (auto = false) => {
      if (
        submittingRef.current ||
        submitted ||
        !attemptId ||
        questions.length === 0
      ) {
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);

      try {
        const serverAnswers = toServerAnswers(answers);

        if (!auto) {
          try {
            await queueSaveProgress(answers);
          } catch (saveError) {
            console.warn("Final progress save warning:", saveError);
          }
        } else {
          try {
            await saveQueueRef.current;
          } catch (saveError) {
            console.warn("Pending progress save warning:", saveError);
          }
        }

        const { data, error: submitError } = await supabase.rpc(
          "submit_exam_session_secure",
          {
            p_attempt_id: attemptId,
            p_answers: serverAnswers,
          }
        );

        if (submitError) throw submitError;

        const result = (
          Array.isArray(data) ? data[0] : data
        ) as SubmitExamResponse | null;

        if (!result) {
          throw new Error("Server tidak mengembalikan hasil ujian.");
        }

        setFinalScore(Number(result.score) || 0);
        setFinalCorrect(Number(result.correct_count) || 0);
        setFinalWrong(Number(result.wrong_count) || 0);
        setFinalUnanswered(Number(result.unanswered_count) || 0);
        setEarnedXp(Number(result.xp_earned) || 0);
        setFinalPassed(Boolean(result.is_passed));

        setSubmitted(true);
        setConfirmOpen(false);

        toast.success(
          auto
            ? "Waktu habis, ujian otomatis dikumpulkan!"
            : "Ujian berhasil dikumpulkan!"
        );
      } catch (err: unknown) {
        console.error("Submit exam error:", err);

        toast.error(
          "Gagal mengumpulkan ujian: " +
            (pesanErrorSiswa(err, "Terjadi kesalahan."))
        );
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [
      attemptId,
      answers,
      questions,
      submitted,
      toServerAnswers,
      queueSaveProgress,
    ]
  );

  // 5. Otomatis mengumpulkan tepat saat waktu kedaluwarsa server.
  useEffect(() => {
    if (!expiresAt || submitted || submitting || !attemptId) return;
    const delay = new Date(expiresAt).getTime() - Date.now();
    const id = window.setTimeout(() => void submit(true), Math.max(0, delay));
    return () => window.clearTimeout(id);
  }, [expiresAt, submitted, submitting, attemptId, submit]);

  // 7. Statistik jawaban. Soal Benar/Salah baru dihitung dijawab bila
  // 3/3 pernyataan sudah dinilai; Jawaban Ganda bila minimal 1 dicentang.
  const answeredCount = useMemo(
    () =>
      questions.filter((question) =>
        isQuestionAnswered(
          toTkaQuestion(question),
          toTkaAnswer(question, answers[question.id])
        )
      ).length,
    [questions, answers]
  );

  const unanswered = Math.max(0, questions.length - answeredCount);
  const progressPercentage =
    questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  const currentQuestion = questions[current];

  const toggleFlag = () => {
    if (!currentQuestion) return;

    setFlagged((previous) => {
      const next = new Set(previous);

      if (next.has(currentQuestion.id)) {
        next.delete(currentQuestion.id);
      } else {
        next.add(currentQuestion.id);
      }

      return next;
    });
  };

  // 8. Loading.
  if (loading) {
    return (
      <div className="min-h-screen bg-background px-4 py-10">
        <PageSkeleton />
      </div>
    );
  }

  // 9. Error.
  if (error) {
    return (
      <div className="min-h-screen bg-background px-4 py-10">
        <ErrorState message={error} onRetry={fetchData} />
      </div>
    );
  }

  if (!exam || (!submitted && (questions.length === 0 || !currentQuestion))) {
    return (
      <div className="min-h-screen bg-background px-4 py-10">
        <EmptyState
          title="Soal tidak tersedia"
          description="Paket ujian ini belum memiliki soal yang dapat dikerjakan."
          action={
            <Button onClick={() => navigate("/dashboard/exams")}>
              Kembali ke Ujian
            </Button>
          }
        />
      </div>
    );
  }

  // 10. Halaman hasil.
  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <Card className="gu-ops-card w-full max-w-2xl overflow-hidden">
          <div className="bg-emerald-50 px-6 py-10 text-center text-slate-950 dark:bg-emerald-500/10 dark:text-white sm:px-10">
            <div className="gu-icon-chip gu-chip-gold mx-auto mb-4 h-16 w-16">
              {finalPassed ? (
                <Trophy className="h-10 w-10" />
              ) : (
                <CheckCircle2 className="h-10 w-10" />
              )}
            </div>

            <Badge className="gu-period-pill border-0 px-3 py-1 hover:bg-teal-50">
              Ujian selesai
            </Badge>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
              {finalPassed
                ? "Selamat, kamu berhasil!"
                : "Ujian berhasil dikumpulkan"}
            </h1>

            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Hasil pengerjaan untuk <strong>{exam.title}</strong> telah
              diproses dan disimpan.
            </p>
          </div>

          <CardContent className="space-y-6 p-5 sm:p-8">
            <div className="grid grid-cols-2 gap-3">
              <div className="gu-ops-card p-5 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Skor akhir
                </p>
                <p className="gu-metric-value mt-2 text-6xl tabular-nums leading-none">
                  {finalScore}%
                  <span className="text-lg font-semibold text-muted-foreground">
                    {" "}/ 100%
                  </span>
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-5 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  XP diperoleh
                </p>
                <p className="gu-metric-value mt-2 flex items-center justify-center gap-1.5 text-5xl tabular-nums leading-none text-emerald-700 dark:text-emerald-300">
                  <Zap className="h-6 w-6 fill-current" />
                  +{earnedXp}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-emerald-50 p-4 text-center dark:bg-emerald-500/10">
                <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Benar</p>
                <p className="gu-metric-value mt-1 text-3xl tabular-nums text-emerald-600 dark:text-emerald-300">
                  {finalCorrect}
                </p>
              </div>

              <div className="rounded-2xl bg-red-50 p-4 text-center dark:bg-red-500/10">
                <AlertCircle className="mx-auto h-5 w-5 text-red-600 dark:text-red-400" />
                <p className="mt-2 text-xs font-bold uppercase tracking-wide text-red-600 dark:text-red-300">Salah</p>
                <p className="gu-metric-value mt-1 text-3xl tabular-nums text-red-600 dark:text-red-300">
                  {finalWrong}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 text-center dark:bg-slate-800/60">
                <CircleHelp className="mx-auto h-5 w-5 text-muted-foreground" />
                <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Kosong</p>
                <p className="gu-metric-value mt-1 text-3xl tabular-nums">
                  {finalUnanswered}
                </p>
              </div>
            </div>

            <div aria-hidden="true" className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="bg-emerald-500" style={{ width: `${(finalCorrect / Math.max(1, finalCorrect + finalWrong + finalUnanswered)) * 100}%` }} />
              <div className="bg-red-400" style={{ width: `${(finalWrong / Math.max(1, finalCorrect + finalWrong + finalUnanswered)) * 100}%` }} />
              <div className="bg-slate-300 dark:bg-slate-600" style={{ width: `${(finalUnanswered / Math.max(1, finalCorrect + finalWrong + finalUnanswered)) * 100}%` }} />
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-emerald-900/10 bg-emerald-50/60 p-4 dark:border-white/10 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-foreground">
                  Status kelulusan
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Batas nilai kelulusan: {exam.passing_score}
                </p>
              </div>

              <Badge
                className={cn(
                  "w-fit px-3 py-1.5",
                  finalPassed
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                )}
              >
                {finalPassed ? "Lulus" : "Belum mencapai batas"}
              </Badge>
            </div>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row">
              <Button
                variant="outline"
                size="lg"
                className="min-h-14 w-full rounded-full text-base font-bold sm:flex-1"
                asChild
              >
                <Link to="/dashboard/exams">Daftar Paket Ujian</Link>
              </Button>

              <Button
                size="lg"
                className="order-first min-h-14 w-full rounded-full bg-emerald-600 text-base font-extrabold text-white shadow-sm hover:bg-emerald-700 sm:order-none sm:flex-1"
                asChild
              >
                <Link to="/dashboard/results">Lihat Hasil Belajar</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 11. Tampilan utama CBT.
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header ujian */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/[0.08] bg-white shadow-sm dark:border-white/10 dark:bg-slate-900">
        <div className="container flex min-h-[68px] items-center justify-between gap-3 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <Logo compact />

            <div className="min-w-0 border-l border-border pl-3 sm:pl-4">
              <p className="max-w-[180px] break-words text-sm font-bold leading-snug text-foreground sm:max-w-md">
                {exam.title}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="hidden sm:inline">{exam.category}</span>
                <span className="hidden sm:inline">•</span>
                <span>
                  Soal {current + 1} dari {questions.length}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <TimerBadge expiresAt={expiresAt} />

            <ThemeToggle />

            <Button
              onClick={() => setConfirmOpen(true)}
              className="hidden min-h-11 rounded-full bg-emerald-600 px-5 font-extrabold text-white shadow-sm hover:bg-emerald-700 sm:inline-flex"
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Kumpulkan
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="h-2 bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-r-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </header>

      <main className="container grid gap-5 py-5 sm:gap-6 sm:py-7 lg:grid-cols-[minmax(0,1fr)_310px]">
        {/* Area soal */}
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Lembar pengerjaan
              </p>
              <h1 className="mt-1 text-lg font-extrabold tracking-tight sm:text-xl">
                Soal nomor {current + 1}
              </h1>
            </div>

            {/* min-w-0 + max-w-full: baris chip tidak boleh meluber
                keluar kolom soal sampai tertutup kartu Navigasi Soal. */}
            <div className="flex min-w-0 max-w-full flex-1 flex-wrap items-center justify-end gap-2">
              <Badge
                variant="outline"
                className="h-auto max-w-full whitespace-normal break-words border-emerald-200 bg-emerald-50 px-3 py-1 text-left font-bold leading-snug text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              >
                {currentQuestion.category || exam.category || "Umum"}
              </Badge>
              {currentQuestion.question_type !== "pilihan_ganda" && (
                <Badge className="border border-sky-200 bg-sky-50 px-3 py-1 font-bold text-sky-700 hover:bg-sky-50 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
                  {questionTypeLabel(currentQuestion.question_type)}
                  {typeof currentQuestion.level === "number"
                    ? ` • ${levelLabel(currentQuestion.level)}`
                    : ""}
                </Badge>
              )}
              {currentQuestion.indicator && (
                // Chip indikator: baris penuh sendiri dan teks membungkus
                // agar terbaca utuh di laptop maupun HP. Sebelumnya
                // max-w-56 truncate di Badge whitespace-nowrap membuat
                // teks terpotong di kedua sisi tanpa elipsis yang rapi.
                <Badge
                  variant="outline"
                  className="h-auto min-w-0 basis-full justify-start whitespace-normal break-words rounded-2xl border-border bg-card px-3 py-1.5 text-left leading-snug text-muted-foreground"
                  title={currentQuestion.indicator}
                >
                  {currentQuestion.indicator}
                </Badge>
              )}
            </div>
          </div>

          <Card className="gu-ops-card overflow-hidden">
            <div className="h-1 bg-emerald-500" />

            <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b border-emerald-900/[0.07] bg-white px-5 py-4 dark:border-white/10 dark:bg-slate-900 sm:px-7">
              <div className="flex items-center gap-2">
                <span className="gu-icon-chip h-10 w-10 text-sm font-extrabold">
                  {current + 1}
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Pertanyaan
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {currentQuestion.question_type ===
                    "kompleks_benar_salah"
                      ? "Nilai setiap pernyataan dengan Benar atau Salah"
                      : currentQuestion.question_type ===
                          "kompleks_jawaban_ganda"
                        ? "Pilih semua jawaban yang benar"
                        : "Pilih satu jawaban yang paling tepat"}
                  </p>
                </div>
              </div>

              <Button
                variant={flagged.has(currentQuestion.id) ? "soft" : "outline"}
                size="sm"
                onClick={toggleFlag}
                aria-pressed={flagged.has(currentQuestion.id)}
                className={cn(
                  "shrink-0 rounded-full",
                  flagged.has(currentQuestion.id) &&
                    "border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
                )}
              >
                <Flag
                  className={cn(
                    "mr-1.5 h-4 w-4",
                    flagged.has(currentQuestion.id) && "fill-current"
                  )}
                />
                <span className="hidden sm:inline">
                  {flagged.has(currentQuestion.id)
                    ? "Ditandai"
                    : "Tandai ragu"}
                </span>
                <span className="sm:hidden">
                  {flagged.has(currentQuestion.id) ? "Ditandai" : "Ragu"}
                </span>
              </Button>
            </CardHeader>

            <CardContent className="space-y-6 px-5 py-6 sm:px-7 sm:py-8">
              <QuestionText
                text={currentQuestion.question_text}
                className="text-lg font-semibold leading-[1.8] text-foreground sm:text-xl"
              />

              {/* Gambar soal */}
              {currentQuestion.image_url && (
                <QuestionImage
                  key={currentQuestion.id}
                  src={currentQuestion.image_url}
                  alt={currentQuestion.image_alt}
                />
              )}

              {currentQuestion.question_type ===
                "kompleks_benar_salah" && (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-muted-foreground">
                    Soal ini dihitung benar bila ketiga pernyataan benar
                    semua. Jawaban bisa diubah sampai ujian dikumpulkan.
                  </p>
                  {currentQuestion.statements.map((statement, stmtIndex) => {
                    const picked = Array.isArray(
                      answers[currentQuestion.id]
                    )
                      ? (answers[currentQuestion.id] as string[])[stmtIndex]
                      : undefined;
                    return (
                      <div
                        key={statement.id}
                        className="gu-ops-card p-4 sm:p-5"
                      >
                        <QuestionText
                          text={`${stmtIndex + 1}. ${statement.text}`}
                          className="text-sm font-medium leading-relaxed sm:text-base"
                        />
                        <div className="mt-3 flex gap-2">
                          {(["Benar", "Salah"] as const).map((value) => {
                            const active = picked === value;
                            return (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={active}
                                disabled={submitting}
                                onClick={() => {
                                  const current = Array.isArray(
                                    answers[currentQuestion.id]
                                  )
                                    ? [
                                        ...(answers[
                                          currentQuestion.id
                                        ] as string[]),
                                      ]
                                    : Array.from(
                                        {
                                          length:
                                            currentQuestion.statements.length,
                                        },
                                        () => ""
                                      );
                                  current[stmtIndex] = value;
                                  handleComplexAnswer(
                                    currentQuestion.id,
                                    current
                                  );
                                }}
                                className={cn(
                                  "flex-1 rounded-full border-2 px-4 py-3 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed sm:flex-none sm:px-6",
                                  active && value === "Benar" &&
                                    "border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400",
                                  active && value === "Salah" &&
                                    "border-rose-600 bg-rose-600/10 text-rose-700 dark:text-rose-400",
                                  !active &&
                                    "border-border bg-background hover:border-primary/40"
                                )}
                              >
                                {value}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {currentQuestion.question_type ===
                "kompleks_jawaban_ganda" && (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-muted-foreground">
                    Soal ini dihitung benar bila pilihanmu persis sama
                    dengan kunci. Jawaban bisa diubah sampai ujian
                    dikumpulkan.
                  </p>
                  {currentQuestion.options.map((option) => {
                    const picked = Array.isArray(
                      answers[currentQuestion.id]
                    )
                      ? (answers[currentQuestion.id] as string[]).includes(
                          option.id
                        )
                      : false;
                    return (
                      <label
                        key={option.id}
                        className={cn(
                          "flex w-full cursor-pointer items-start gap-3 rounded-[1.25rem] border-2 p-4 text-left transition-all sm:items-center sm:gap-4 sm:p-5",
                          picked
                            ? "border-emerald-500 bg-emerald-50/80 shadow-sm dark:bg-emerald-500/10"
                            : "border-emerald-900/10 bg-white hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-white/10 dark:bg-slate-900 dark:hover:bg-emerald-950/30"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={picked}
                          disabled={submitting}
                          onChange={() => {
                            const current = Array.isArray(
                              answers[currentQuestion.id]
                            )
                              ? [
                                  ...(answers[
                                    currentQuestion.id
                                  ] as string[]),
                                ]
                              : [];
                            handleComplexAnswer(
                              currentQuestion.id,
                              picked
                                ? current.filter((id) => id !== option.id)
                                : [...current, option.id]
                            );
                          }}
                          aria-label={`Pilihan ${option.id}: ${option.text}`}
                          className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-emerald-600 sm:mt-0"
                        />
                        <span
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                            picked
                              ? "bg-primary text-primary-foreground"
                              : "bg-emerald-50 text-teal-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                          )}
                        >
                          {option.id}
                        </span>
                        <QuestionText
                          text={option.text}
                          inline
                          className="flex-1 pt-1 text-sm leading-relaxed sm:pt-0 sm:text-base"
                        />
                        {picked && (
                          <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-primary sm:mt-0" />
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              {currentQuestion.question_type === "pilihan_ganda" && (
              <div
                className="space-y-3"
                role="radiogroup"
                aria-label="Pilihan jawaban"
              >
                {currentQuestion.options.map((option, index) => {
                  const selected = answers[currentQuestion.id] === index;

                  return (
                    <button
                      key={option.id || index}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        handleAnswerSelect(currentQuestion.id, index)
                      }
                      disabled={submitting}
                      className={cn(
                        "group flex min-h-[64px] w-full items-start gap-3 rounded-[1.25rem] border-2 p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-70 sm:items-center sm:gap-4 sm:p-5",
                        selected
                          ? "border-emerald-600 bg-emerald-50 shadow-md ring-2 ring-emerald-500/25 dark:bg-emerald-500/10"
                          : "border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-white/10 dark:bg-slate-900 dark:hover:bg-emerald-950/30"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold transition-all",
                          selected
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-emerald-50 text-teal-700 group-hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300"
                        )}
                      >
                        {option.id || String.fromCharCode(65 + index)}
                      </span>

                      <QuestionText
                        text={option.text}
                        inline
                        className={cn(
                          "flex-1 pt-1 text-sm leading-relaxed sm:pt-0 sm:text-base",
                          selected
                            ? "font-semibold text-foreground"
                            : "font-medium text-foreground/85",
                        )}
                      />

                      {selected && (
                        <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-primary sm:mt-0" />
                      )}
                    </button>
                  );
                })}
              </div>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  variant="outline"
                  className="min-h-12 w-full rounded-full px-6 font-bold sm:w-auto"
                  disabled={current === 0 || submitting}
                  onClick={() => setCurrent((previous) => previous - 1)}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Sebelumnya
                </Button>

                {current < questions.length - 1 ? (
                  <Button
                    className="min-h-12 w-full rounded-full bg-emerald-600 px-8 text-base font-extrabold text-white shadow-sm hover:bg-emerald-700 sm:w-auto"
                    onClick={() => setCurrent((previous) => previous + 1)}
                    disabled={submitting}
                  >
                    Berikutnya
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    className="min-h-12 w-full rounded-full bg-emerald-600 px-8 text-base font-extrabold text-white shadow-sm hover:bg-emerald-700 sm:w-auto"
                    onClick={() => setConfirmOpen(true)}
                    disabled={submitting}
                  >
                    <Send className="mr-2 h-4 w-4" />
                    Selesaikan Ujian
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Navigasi ringkas untuk layar kecil */}
          <Card className="gu-ops-card lg:hidden">
            <CardContent className="space-y-4 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4 text-primary" />
                  <p className="text-sm font-bold">Navigasi soal</p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {answeredCount}/{questions.length} dijawab
                </span>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Dijawab</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-white dark:bg-slate-900" />Belum</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" />Ditandai ragu</span>
              </div>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                {questions.map((item, index) => {
                  const done = isQuestionAnswered(
                    toTkaQuestion(item),
                    toTkaAnswer(item, answers[item.id])
                  );
                  const isFlag = flagged.has(item.id);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrent(index)}
                      disabled={submitting}
                      aria-label={`Soal ${index + 1}${
                        done ? ", sudah dijawab" : ", belum dijawab"
                      }${isFlag ? ", ditandai" : ""}`}
                      aria-current={index === current ? "step" : undefined}
                      className={cn(
                        "relative flex h-11 items-center justify-center rounded-xl border text-sm font-bold tabular-nums transition-all",
                        index === current &&
                          "border-primary bg-primary text-primary-foreground ring-2 ring-primary/20",
                        index !== current &&
                          done &&
                          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                        index !== current &&
                          !done &&
                          "border-border bg-card text-muted-foreground hover:border-primary/40"
                      )}
                    >
                      {index + 1}
                      {isFlag && (
                        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-background" />
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Panel samping desktop */}
        <aside className="hidden space-y-4 lg:block">
          <Card className="gu-ops-card sticky top-24 overflow-hidden">
            <div className="border-b border-emerald-900/[0.07] bg-white px-5 py-4 dark:border-white/10 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">Navigasi Soal</CardTitle>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Pilih nomor untuk berpindah soal.
              </p>
            </div>

            <CardContent className="space-y-5 p-5">
              <div className="grid grid-cols-5 gap-2">
                {questions.map((item, index) => {
                  const done = isQuestionAnswered(
                    toTkaQuestion(item),
                    toTkaAnswer(item, answers[item.id])
                  );
                  const isFlag = flagged.has(item.id);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrent(index)}
                      disabled={submitting}
                      aria-label={`Soal ${index + 1}${
                        done ? ", sudah dijawab" : ", belum dijawab"
                      }${isFlag ? ", ditandai" : ""}`}
                      aria-current={index === current ? "step" : undefined}
                      className={cn(
                        "relative flex h-11 items-center justify-center rounded-xl border text-sm font-bold tabular-nums transition-all",
                        index === current &&
                          "border-primary bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/20",
                        index !== current &&
                          done &&
                          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300",
                        index !== current &&
                          !done &&
                          "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-primary"
                      )}
                    >
                      {index + 1}
                      {isFlag && (
                        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-card" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Progres jawaban</span>
                  <span className="font-bold text-foreground">
                    {Math.round(progressPercentage)}%
                  </span>
                </div>
                <Progress value={progressPercentage} className="h-2" />

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded-2xl bg-emerald-50 p-3.5 dark:bg-emerald-500/10">
                    <p className="text-xs text-muted-foreground">Dijawab</p>
                    <p className="gu-metric-value mt-1 text-xl text-emerald-700 dark:text-emerald-300">
                      {answeredCount}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                    <p className="text-xs text-muted-foreground">
                      Belum dijawab
                    </p>
                    <p className="gu-metric-value mt-1 text-xl">
                      {unanswered}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-full bg-amber-50 px-4 py-2.5 dark:bg-amber-500/10">
                  <span className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                    <Flag className="h-3.5 w-3.5" />
                    Soal ditandai
                  </span>
                  <span className="text-sm font-extrabold text-amber-700 dark:text-amber-300">
                    {flagged.size}
                  </span>
                </div>
              </div>

              <Button
                className="min-h-12 w-full rounded-full bg-emerald-600 text-base font-extrabold text-white shadow-sm hover:bg-emerald-700"
                onClick={() => setConfirmOpen(true)}
                disabled={submitting}
              >
                <Send className="mr-2 h-4 w-4" />
                Kumpulkan Ujian
              </Button>

              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Pastikan jawaban sudah diperiksa sebelum mengumpulkan ujian.
              </p>
            </CardContent>
          </Card>
        </aside>
      </main>

      {/* Konfirmasi pengumpulan */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Kumpulkan ujian?"
        description={
          unanswered > 0
            ? `Masih ada ${unanswered} soal yang belum dijawab. Setelah dikumpulkan, jawaban tidak dapat diubah.`
            : "Semua soal sudah dijawab. Setelah dikumpulkan, jawaban tidak dapat diubah."
        }
        confirmLabel={submitting ? "Menyimpan..." : "Ya, kumpulkan"}
        cancelLabel="Kembali mengerjakan"
        onConfirm={() => submit(false)}
      />
    </div>
  );
}
