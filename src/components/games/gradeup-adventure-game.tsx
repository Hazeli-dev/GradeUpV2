
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { QuestionText } from "@/components/shared/question-text";
import { QuestionImage } from "@/components/shared/question-image";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Compass,
  GraduationCap,
  Map,
  Mountain,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  XCircle,
} from "lucide-react";
import { pesanErrorSiswa } from "@/lib/pesan-error";

type EducationLevel = "SD/MI" | "SMP/MTs" | "SMA/MA/SMK";

type AdventureQuestion = {
  question_order: number;
  question_text: string;
  options: { id: string; text: string }[];
  image_url: string | null;
  image_alt: string | null;
  checkpoint: number;
};

type AdventureSession = {
  session_id: string;
  total_questions: number;
  total_checkpoints: number;
  question: AdventureQuestion;
};

type AnswerFeedback = {
  correct: boolean;
  correct_answer: string;
  explanation: string | null;
  correct_count: number;
};

type AdventureResult = {
  correct_count: number;
  wrong_count: number;
  total_questions: number;
  score: number;
};

const educationLevels: EducationLevel[] = [
  "SD/MI",
  "SMP/MTs",
  "SMA/MA/SMK",
];

const gradeOptions: Record<EducationLevel, number[]> = {
  "SD/MI": [1, 2, 3, 4, 5, 6],
  "SMP/MTs": [7, 8, 9],
  "SMA/MA/SMK": [10, 11, 12],
};

const checkpoints = [
  { number: 1, name: "Gerbang Pengetahuan", icon: "🌳" },
  { number: 2, name: "Hutan Misteri", icon: "🌲" },
  { number: 3, name: "Lembah Tantangan", icon: "🏞️" },
  { number: 4, name: "Gunung Ilmu", icon: "⛰️" },
  { number: 5, name: "Puncak Kejayaan", icon: "🏆" },
];

export default function GradeUpAdventureGame() {
  const [educationLevel, setEducationLevel] =
    useState<EducationLevel>("SD/MI");

  const [grade, setGrade] = useState<number>(6);
  const [subject, setSubject] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [subjectError, setSubjectError] = useState("");
  const [subjectReload, setSubjectReload] = useState(0);

  const [startingGame, setStartingGame] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [gameError, setGameError] = useState("");

  const [gameSession, setGameSession] =
    useState<AdventureSession | null>(null);

  const [currentQuestion, setCurrentQuestion] =
    useState<AdventureQuestion | null>(null);

  const [selectedAnswer, setSelectedAnswer] = useState("");
  const [feedback, setFeedback] =
    useState<AnswerFeedback | null>(null);

  const [nextQuestion, setNextQuestion] =
    useState<AdventureQuestion | null>(null);

  const [gameResult, setGameResult] =
    useState<AdventureResult | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadSubjects = async () => {
      setLoadingSubjects(true);
      setSubjectError("");
      setSubjects([]);
      setSubject("");

      try {
        const { data, error } = await supabase.rpc(
          "get_adventure_subjects",
          {
            p_grade: grade,
          }
        );

        if (error) throw error;

        if (!cancelled) {
          const availableSubjects = (data ?? [])
            .map((item: { category: string }) => item.category)
            .filter((category: string) => Boolean(category));

          setSubjects(availableSubjects);
        }
      } catch (error) {
        console.error("Gagal memuat mata pelajaran Adventure:", error);

        if (!cancelled) {
          setSubjectError(
            "Mata pelajaran gagal dimuat. Silakan coba lagi."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingSubjects(false);
        }
      }
    };

    loadSubjects();

    return () => {
      cancelled = true;
    };
  }, [grade, subjectReload]);

  const resetGame = () => {
    setGameSession(null);
    setCurrentQuestion(null);
    setSelectedAnswer("");
    setFeedback(null);
    setNextQuestion(null);
    setGameResult(null);
    setGameError("");
  };

  const handleLevelChange = (value: EducationLevel) => {
    resetGame();
    setEducationLevel(value);
    setGrade(gradeOptions[value][0]);
  };

  const getSubjectLabel = (category: string) => {
    return category.replace(` ${educationLevel}`, "").trim();
  };

  const handleStartAdventure = async () => {
    if (!subject || startingGame) return;

    setStartingGame(true);
    setGameError("");
    resetGame();

    try {
      const { data, error } = await supabase.rpc(
        "start_adventure_secure",
        {
          p_grade: grade,
          p_category: subject,
        }
      );

      if (error) throw error;

      if (!data?.success || !data?.session_id || !data?.question) {
        throw new Error("Data petualangan tidak valid.");
      }

      const session = data as AdventureSession;

      setGameSession(session);
      setCurrentQuestion(session.question);
    } catch (error) {
      console.error("Gagal memulai GradeUp Adventure:", error);

      setGameError(
        pesanErrorSiswa(error, "Petualangan gagal dimulai. Silakan coba lagi.")
      );
    } finally {
      setStartingGame(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (
      !gameSession ||
      !currentQuestion ||
      !selectedAnswer ||
      submittingAnswer ||
      feedback
    ) {
      return;
    }

    setSubmittingAnswer(true);
    setGameError("");

    try {
      const { data, error } = await supabase.rpc(
        "answer_adventure_question_secure",
        {
          p_session_id: gameSession.session_id,
          p_question_order: currentQuestion.question_order,
          p_answer: selectedAnswer,
        }
      );

      if (error) throw error;

      if (!data?.success) {
        throw new Error(
          data?.message || "Jawaban gagal diproses."
        );
      }

      setFeedback({
        correct: data.correct,
        correct_answer: data.correct_answer,
        explanation: data.explanation,
        correct_count: data.correct_count,
      });

      if (data.completed) {
        setGameResult({
          correct_count: data.correct_count,
          wrong_count: data.wrong_count,
          total_questions: data.total_questions,
          score: data.score,
        });
      } else if (data.question) {
        setNextQuestion(data.question);
      } else {
        throw new Error("Soal berikutnya tidak ditemukan.");
      }
    } catch (error) {
      console.error("Gagal mengirim jawaban Adventure:", error);

      setGameError(
        pesanErrorSiswa(error, "Jawaban gagal dikirim. Silakan coba lagi.")
      );
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleNextQuestion = () => {
    if (!nextQuestion) return;

    setCurrentQuestion(nextQuestion);
    setNextQuestion(null);
    setSelectedAnswer("");
    setFeedback(null);
    setGameError("");
  };

  const currentCheckpoint = currentQuestion
    ? checkpoints[currentQuestion.checkpoint - 1]
    : null;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="gu-ops-hero relative overflow-hidden p-6 text-slate-950 dark:text-white md:p-9">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-emerald-100/70 dark:bg-emerald-500/10" />
        <div className="absolute -bottom-20 right-32 h-56 w-56 rounded-full bg-teal-50 dark:bg-emerald-500/10" />

        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <div className="gu-period-pill mb-4 gap-2 px-3 py-1.5 text-sm">
              <Sparkles size={16} />
              GradeUp Games
            </div>

            <h1 className="text-3xl font-extrabold md:text-4xl">
              GradeUp Adventure
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 md:text-base">
              Jelajahi dunia pengetahuan, pecahkan tantangan,
              dan taklukkan lima checkpoint dalam satu petualangan!
            </p>

            <div className="mt-5 flex flex-wrap gap-3 text-sm">
              <span className="gu-period-pill px-3 py-1.5 text-xs">
                🧭 Mode Solo
              </span>
              <span className="gu-period-pill px-3 py-1.5 text-xs">
                📚 25 Soal
              </span>
              <span className="gu-period-pill px-3 py-1.5 text-xs">
                🏆 5 Checkpoint
              </span>
            </div>
          </div>

          <div className="gu-icon-chip hidden h-36 w-36 shrink-0 items-center justify-center rounded-[1.25rem] md:flex">
            <Compass size={82} strokeWidth={1.3} />
          </div>
        </div>
      </section>

      {/* Game Screen */}
      {gameSession && currentQuestion ? (
        <section className="space-y-6">
          {/* Progress */}
          <div className="gu-ops-card p-5 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Petualangan sedang berlangsung
                </p>
                <h2 className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                  {currentCheckpoint?.icon}{" "}
                  {currentCheckpoint?.name}
                </h2>
              </div>

              <span className="gu-period-pill px-4 py-2 text-sm">
                Soal {currentQuestion.question_order}/25
              </span>
            </div>

            <div className="mt-5 h-3 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{
                  width: `${(currentQuestion.question_order / 25) * 100}%`,
                }}
              />
            </div>

            <div className="mt-5 grid grid-cols-5 gap-2">
              {checkpoints.map((checkpoint) => {
                const active =
                  checkpoint.number === currentQuestion.checkpoint;
                const completed =
                  checkpoint.number < currentQuestion.checkpoint;

                return (
                  <div
                    key={checkpoint.number}
                    className={`rounded-2xl border p-2.5 text-center ${
                      active
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50"
                        : completed
                          ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30"
                          : "border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800"
                    }`}
                  >
                    <div className="text-xl">
                      {completed ? "✓" : checkpoint.icon}
                    </div>
                    <p className="mt-1 text-[10px] font-bold text-gray-600 dark:text-gray-300 sm:text-xs">
                      {checkpoint.number}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Question */}
          <div className="gu-ops-card p-5 md:p-8">
            <div className="mb-5 flex items-center gap-2">
              <span className="gu-period-pill px-3 py-1.5 text-xs">
                CHECKPOINT {currentQuestion.checkpoint}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Tantangan {((currentQuestion.question_order - 1) % 5) + 1} dari 5
              </span>
            </div>

            <h2 className="text-lg font-bold leading-relaxed text-gray-900 dark:text-white md:text-xl">
              <QuestionText text={currentQuestion.question_text} />
            </h2>

            {currentQuestion.image_url && (
              <QuestionImage
                src={currentQuestion.image_url}
                alt={currentQuestion.image_alt}
                className="mt-5"
              />
            )}

            <div className="mt-6 space-y-3">
              {currentQuestion.options.map((option) => {
                const isSelected = selectedAnswer === option.id;
                const isCorrectOption =
                  feedback?.correct_answer?.toUpperCase() ===
                  option.id.toUpperCase();

                let optionClass =
                  "border-emerald-900/10 bg-white hover:border-emerald-400 hover:bg-emerald-50 dark:border-white/10 dark:bg-slate-900 dark:hover:bg-emerald-950/30";

                if (feedback && isCorrectOption) {
                  optionClass =
                    "border-green-500 bg-green-50 text-green-800 dark:border-green-500 dark:bg-green-950/30 dark:text-green-300";
                } else if (feedback && isSelected && !feedback.correct) {
                  optionClass =
                    "border-red-500 bg-red-50 text-red-800 dark:border-red-500 dark:bg-red-950/30 dark:text-red-300";
                } else if (isSelected) {
                  optionClass =
                    "border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900";
                }

                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={Boolean(feedback) || submittingAnswer}
                    onClick={() => setSelectedAnswer(option.id)}
                    className={`flex w-full items-center gap-4 rounded-[1.25rem] border p-4 sm:p-5 text-left transition-colors disabled:cursor-default ${optionClass}`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-extrabold text-teal-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                      {option.id}
                    </span>

                    <QuestionText
                      text={option.text}
                      inline
                      className="flex-1 text-sm font-medium leading-relaxed"
                    />

                    {feedback && isCorrectOption && (
                      <CheckCircle2
                        size={21}
                        className="shrink-0 text-green-600"
                      />
                    )}

                    {feedback &&
                      isSelected &&
                      !feedback.correct && (
                        <XCircle
                          size={21}
                          className="shrink-0 text-red-600"
                        />
                      )}
                  </button>
                );
              })}
            </div>

            {/* Feedback */}
            {feedback && (
              <div
                className={`mt-6 rounded-2xl border p-5 ${
                  feedback.correct
                    ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30"
                    : "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30"
                }`}
              >
                <div className="flex items-center gap-2">
                  {feedback.correct ? (
                    <CheckCircle2 className="text-green-600" size={23} />
                  ) : (
                    <XCircle className="text-red-600" size={23} />
                  )}

                  <h3
                    className={`font-bold ${
                      feedback.correct
                        ? "text-green-700 dark:text-green-300"
                        : "text-red-700 dark:text-red-300"
                    }`}
                  >
                    {feedback.correct
                      ? "Jawaban Benar!"
                      : "Belum Tepat"}
                  </h3>
                </div>

                <p className="mt-3 text-sm text-gray-700 dark:text-gray-200">
                  Jawaban yang benar:{" "}
                  <strong>{feedback.correct_answer}</strong>
                </p>

                {feedback.explanation && (
                  <div className="mt-3 border-t border-gray-200/70 pt-3 dark:border-gray-700">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Pembahasan
                    </p>
                    <QuestionText
                      text={feedback.explanation}
                      className="mt-2 text-sm leading-relaxed text-gray-700 dark:text-gray-200"
                    />
                  </div>
                )}
              </div>
            )}

            {gameError && (
              <p className="mt-4 text-sm text-red-600 dark:text-red-400">
                {gameError}
              </p>
            )}

            {/* Actions */}
            {!feedback ? (
              <button
                type="button"
                onClick={handleSubmitAnswer}
                disabled={!selectedAnswer || submittingAnswer}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-gray-400 disabled:opacity-60 dark:disabled:bg-gray-700"
              >
                {submittingAnswer
                  ? "Memeriksa Jawaban..."
                  : "Kunci Jawaban"}
                {!submittingAnswer && <ArrowRight size={18} />}
              </button>
            ) : gameResult ? (
              <button
                type="button"
                onClick={resetGame}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 font-bold text-white transition-colors hover:bg-emerald-700"
              >
                Lihat Halaman Pemilihan
                <RotateCcw size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextQuestion}
                disabled={!nextQuestion}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                Lanjut ke Soal Berikutnya
                <ChevronRight size={19} />
              </button>
            )}
          </div>
        </section>
      ) : gameResult ? (
        /* Result */
        <section className="gu-ops-card p-6 text-center md:p-10">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/40">
            <Trophy size={42} className="text-amber-500" />
          </div>

          <p className="mt-5 text-sm font-bold uppercase tracking-widest text-teal-700 dark:text-emerald-300">
            Petualangan Selesai
          </p>

          <h2 className="mt-2 text-2xl font-extrabold text-gray-900 dark:text-white md:text-3xl">
            Selamat! Kamu Menyelesaikan Petualangan
          </h2>

          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
            Kamu telah melewati seluruh lima checkpoint GradeUp Adventure.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Nilai
              </p>
              <p className="gu-metric-value mt-2 text-3xl text-emerald-700 dark:text-emerald-300">
                {gameResult.score}
              </p>
            </div>

            <div className="rounded-2xl bg-green-50 p-4 dark:bg-green-950/30">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Benar
              </p>
              <p className="gu-metric-value mt-2 text-3xl text-emerald-600 dark:text-emerald-300">
                {gameResult.correct_count}
              </p>
            </div>

            <div className="rounded-2xl bg-red-50 p-4 dark:bg-red-950/30">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Salah
              </p>
              <p className="gu-metric-value mt-2 text-3xl text-red-600 dark:text-red-300">
                {gameResult.wrong_count}
              </p>
            </div>

            <div className="rounded-2xl bg-gray-100 p-4 dark:bg-gray-800">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Total Soal
              </p>
              <p className="gu-metric-value mt-2 text-3xl">
                {gameResult.total_questions}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetGame}
            className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-7 py-3.5 font-bold text-white transition-colors hover:bg-emerald-700 md:w-auto"
          >
            <RotateCcw size={18} />
            Kembali ke Pemilihan
          </button>
        </section>
      ) : (
        <>
          {/* Selection */}
          <section className="gu-ops-card p-5 md:p-7">
            <div className="mb-6">
              <div className="flex items-center gap-2">
                <GraduationCap className="text-teal-700 dark:text-emerald-300" size={22} />
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Persiapkan Petualanganmu
                </h2>
              </div>

              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                Pilih jenjang dan kelas sebelum menentukan mata pelajaran.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
                  Jenjang Pendidikan
                </label>

                <select
                  value={educationLevel}
                  onChange={(event) =>
                    handleLevelChange(event.target.value as EducationLevel)
                  }
                  className="w-full rounded-2xl border border-emerald-900/10 bg-white px-4 py-3.5 text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-white/10 dark:bg-slate-900 dark:text-white dark:text-white"
                >
                  {educationLevels.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
                  Kelas
                </label>

                <select
                  value={grade}
                  onChange={(event) => {
                    resetGame();
                    setGrade(Number(event.target.value));
                  }}
                  className="w-full rounded-2xl border border-emerald-900/10 bg-white px-4 py-3.5 text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-white/10 dark:bg-slate-900 dark:text-white dark:text-white"
                >
                  {gradeOptions[educationLevel].map((item) => (
                    <option key={item} value={item}>
                      Kelas {item}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
                Mata Pelajaran
              </label>

              <select
                value={subject}
                onChange={(event) => {
                  setSubject(event.target.value);
                  setGameError("");
                }}
                disabled={loadingSubjects || subjects.length === 0}
                className="w-full rounded-2xl border border-emerald-900/10 bg-white px-4 py-3.5 text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
              >
                <option value="">
                  {loadingSubjects
                    ? "Memuat mata pelajaran..."
                    : subjects.length > 0
                      ? "Pilih mata pelajaran"
                      : "Belum ada mata pelajaran tersedia"}
                </option>

                {subjects.map((item) => (
                  <option key={item} value={item}>
                    {getSubjectLabel(item)}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                {loadingSubjects
                  ? "Sedang mengambil data dari bank soal GradeUp..."
                  : subjectError
                    ? subjectError
                    : subjects.length > 0
                      ? `${subjects.length} mata pelajaran tersedia untuk kelas ${grade}.`
                      : "Belum ditemukan soal untuk kelas yang dipilih."}
              </p>

              {subjectError && (
                <button
                  type="button"
                  onClick={() => setSubjectReload((value) => value + 1)}
                  className="mt-2 text-xs font-semibold text-teal-700 dark:text-emerald-300 hover:underline"
                >
                  Coba muat ulang mata pelajaran
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleStartAdventure}
              disabled={!subject || startingGame || loadingSubjects}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-gray-400 disabled:opacity-60 dark:disabled:bg-gray-700"
            >
              {startingGame
                ? "Menyiapkan Petualangan..."
                : "Mulai Petualangan"}
              {!startingGame && <ArrowRight size={18} />}
            </button>

            {gameError && (
              <p className="mt-3 text-sm text-red-600 dark:text-red-400">
                {gameError}
              </p>
            )}
          </section>

          {/* Checkpoint Map */}
          <section className="gu-ops-card p-5 md:p-7">
            <div className="mb-6 flex items-center gap-3">
              <Map className="text-teal-700 dark:text-emerald-300" size={23} />

              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Peta Petualangan
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Lima checkpoint menantimu.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {checkpoints.map((checkpoint) => (
                <div
                  key={checkpoint.number}
                  className="gu-ops-card p-4 text-center"
                >
                  <div className="gu-icon-chip mx-auto h-14 w-14 text-3xl">
                    {checkpoint.icon}
                  </div>

                  <p className="mt-3 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-emerald-300">
                    Checkpoint {checkpoint.number}
                  </p>

                  <h3 className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                    {checkpoint.name}
                  </h3>

                  <p className="mt-2 flex items-center justify-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                    <Star size={13} />
                    5 Tantangan
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-2xl bg-emerald-50/70 p-4 text-sm text-slate-600 dark:bg-emerald-950/30 dark:text-slate-300">
              <div className="flex items-start gap-3">
                <Trophy className="mt-0.5 shrink-0 text-amber-500" size={19} />
                <p>
                  Selesaikan seluruh 25 soal untuk menuntaskan
                  satu perjalanan petualangan.
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      <div className="flex items-center justify-center gap-2 pb-2 text-xs text-gray-400">
        <BookOpen size={14} />
        Belajar sambil menjelajah bersama GradeUp
        <Mountain size={14} />
      </div>
    </div>
  );
}
