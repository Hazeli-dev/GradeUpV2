/**
 * Kuis Latihan TKA GradeUp — 10 soal satu halaman.
 *
 * - Urutan menanjak Level 1 → 5 (diurutkan sekali saat muat).
 * - Jawaban terkunci sesudah dipilih; pembahasan langsung muncul.
 * - Pilihan Ganda: klik satu opsi -> terkunci.
 * - Benar/Salah: tiap pernyataan dikunci sesudah dipilih; pembahasan
 *   muncul bila 3/3 pernyataan sudah dinilai. Soal dihitung Benar
 *   hanya bila ketiga pernyataan benar (all-or-nothing) — jumlah
 *   pernyataan yang benar tetap ditampilkan ("2 dari 3 pernyataan
 *   benar") supaya penilaiannya terasa adil.
 * - Jawaban Ganda: checkbox; tombol "Periksa Jawaban" nonaktif sampai
 *   minimal satu pilihan dicentang; sesudah diperiksa terkunci.
 * - Panel skor: Total / Benar / Salah / Belum Dijawab + donat
 *   (SVG murni, tanpa dependensi grafik) + tombol Ulangi Latihan.
 *
 * Komponen ini murni latihan klien (kunci & pembahasan memang dimuat
 * bersama soal). BUKAN jalur ujian resmi: ujian
 * berwaktu tetap lewat mesin ujian server (`submit_exam_session_secure`)
 * yang tidak pernah mengirim kunci ke browser.
 */

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ListChecks,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { QuestionText } from "@/components/shared/question-text";
import { QuestionImage } from "@/components/shared/question-image";
import { cn } from "@/lib/utils";
import {
  gradeQuestion,
  isQuestionAnswered,
  levelLabel,
  questionTypeLabel,
  sortQuizByLevel,
  type TkaAnswer,
  type TkaQuestion,
} from "@/utils/complex-questions";

export interface TkaQuizProps {
  questions: TkaQuestion[];
  title?: string;
  subtitle?: string;
}

type AnswersState = Record<string, TkaAnswer>;
type LockedState = Record<string, boolean>;

function ScoreDonut({
  correct,
  wrong,
  unanswered,
  total,
}: {
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
}) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { value: correct, color: "#059669" },
    { value: wrong, color: "#e11d48" },
    { value: unanswered, color: "#cbd5e1" },
  ];
  let offset = 0;
  return (
    <div
      className="relative h-32 w-32 shrink-0"
      role="img"
      aria-label={`Donat skor: ${correct} benar, ${wrong} salah, ${unanswered} belum dijawab dari ${total} soal`}
    >
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="14"
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        {segments.map((segment) => {
          const length =
            total > 0 ? (segment.value / total) * circumference : 0;
          const dashOffset = -offset;
          offset += length;
          if (length <= 0) return null;
          return (
            <circle
              key={segment.color}
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth="14"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={dashOffset}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-black text-foreground">
          {total > 0 ? Math.round((correct / total) * 100) : 0}
        </span>
        <span className="text-[11px] font-semibold text-muted-foreground">
          dari 100
        </span>
      </div>
    </div>
  );
}

function ExplanationBox({
  question,
  answer,
}: {
  question: TkaQuestion;
  answer: TkaAnswer;
}) {
  const result = gradeQuestion(question, answer);
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 text-sm leading-relaxed",
        result.isCorrect
          ? "border-emerald-500/40 bg-emerald-500/5"
          : "border-rose-500/30 bg-rose-500/5"
      )}
    >
      <p className="flex items-center gap-2 font-bold">
        {result.isCorrect ? (
          <>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span className="text-emerald-700 dark:text-emerald-400">
              Jawaban benar
            </span>
          </>
        ) : (
          <>
            <XCircle className="h-5 w-5 text-rose-600" />
            <span className="text-rose-700 dark:text-rose-400">
              Jawaban belum benar
            </span>
          </>
        )}
      </p>

      {question.question_type === "kompleks_benar_salah" &&
        result.perStatement && (
          <ul className="mt-3 space-y-1.5">
            {question.statements?.map((statement, index) => (
              <li key={statement.id} className="flex items-start gap-2">
                {result.perStatement?.[index] ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>
                  Pernyataan {index + 1}: kunci{" "}
                  <strong>
                    {question.correct_answers?.[index] ?? "—"}
                  </strong>
                  {" — "}
                  {result.perStatement?.[index]
                    ? "kamu benar"
                    : `kamu menjawab ${Array.isArray(answer) ? answer[index] : "—"}`}
                </span>
              </li>
            ))}
          </ul>
        )}

      {question.question_type === "kompleks_benar_salah" &&
        result.perStatement && (
          <p className="mt-3 text-xs font-semibold text-muted-foreground">
            {result.perStatement.filter(Boolean).length} dari{" "}
            {result.perStatement.length} pernyataan benar. Soal ini
            dihitung benar bila semua pernyataan benar.
          </p>
        )}

      {question.question_type === "kompleks_jawaban_ganda" && (
        <p className="mt-3">
          Kunci:{" "}
          <strong>
            {(question.correct_answers ?? []).join(", ") || "—"}
          </strong>
          {typeof result.selectedCorrectCount === "number" && (
            <>
              {" — "}
              kamu memilih {result.selectedCorrectCount} dari{" "}
              {result.totalCorrectCount} jawaban yang benar
            </>
          )}
          .
        </p>
      )}

      {question.explanation ? (
        <div className="mt-3 border-t border-border/60 pt-3">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Pembahasan
          </p>
          <QuestionText
            text={question.explanation}
            className="mt-1 text-sm leading-relaxed text-foreground/90"
          />
        </div>
      ) : null}
    </div>
  );
}

export default function TkaQuiz({
  questions,
  title = "Latihan TKA",
  subtitle = "10 soal, urutan menanjak dari Level 1 ke Level 5. Jawaban terkunci sesudah dipilih dan pembahasan langsung muncul.",
}: TkaQuizProps) {
  const ordered = useMemo(() => sortQuizByLevel(questions), [questions]);
  const [answers, setAnswers] = useState<AnswersState>({});
  const [locked, setLocked] = useState<LockedState>({});

  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    ordered.forEach((question) => {
      if (!locked[question.id]) return;
      if (gradeQuestion(question, answers[question.id]).isCorrect) {
        correct += 1;
      } else {
        wrong += 1;
      }
    });
    return {
      total: ordered.length,
      correct,
      wrong,
      unanswered: ordered.length - correct - wrong,
    };
  }, [ordered, answers, locked]);

  const lockQuestion = (questionId: string) =>
    setLocked((current) => ({ ...current, [questionId]: true }));

  const handleSingleChoice = (question: TkaQuestion, optionId: string) => {
    if (locked[question.id]) return;
    setAnswers((current) => ({ ...current, [question.id]: optionId }));
    lockQuestion(question.id);
  };

  const handleTrueFalse = (
    question: TkaQuestion,
    statementIndex: number,
    value: "Benar" | "Salah"
  ) => {
    if (locked[question.id]) return;
    const current = Array.isArray(answers[question.id])
      ? [...(answers[question.id] as string[])]
      : Array.from(
          { length: question.statements?.length ?? 3 },
          () => ""
        );
    if (current[statementIndex] === value) return;
    current[statementIndex] = value;
    const next = { ...answers, [question.id]: current };
    setAnswers(next);
    if (
      current.length === (question.statements?.length ?? 3) &&
      current.every((item) => item === "Benar" || item === "Salah")
    ) {
      lockQuestion(question.id);
    }
  };

  const toggleMultiChoice = (question: TkaQuestion, optionId: string) => {
    if (locked[question.id]) return;
    const current = Array.isArray(answers[question.id])
      ? [...(answers[question.id] as string[])]
      : [];
    const next = current.includes(optionId)
      ? current.filter((id) => id !== optionId)
      : [...current, optionId];
    setAnswers((prev) => ({ ...prev, [question.id]: next }));
  };

  const reset = () => {
    setAnswers({});
    setLocked({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (ordered.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-sm text-muted-foreground">
          Belum ada soal latihan untuk topik ini.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Panel skor */}
      <Card className="border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:border-emerald-900/40 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/40">
        <CardContent className="flex flex-wrap items-center gap-5 p-5 sm:p-6">
          <ScoreDonut
            correct={stats.correct}
            wrong={stats.wrong}
            unanswered={stats.unanswered}
            total={stats.total}
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
            <dl className="mt-4 grid grid-cols-4 gap-3 text-center">
              {[
                { label: "Total", value: stats.total, tone: "" },
                {
                  label: "Benar",
                  value: stats.correct,
                  tone: "text-emerald-700 dark:text-emerald-400",
                },
                {
                  label: "Salah",
                  value: stats.wrong,
                  tone: "text-rose-600 dark:text-rose-400",
                },
                { label: "Belum", value: stats.unanswered, tone: "" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-border bg-card/80 px-2 py-2"
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd
                    className={cn(
                      "mt-0.5 text-xl font-black tabular-nums",
                      item.tone
                    )}
                  >
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-600" />
              Benar
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-600" />
              Salah
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-300" />
              Belum dijawab
            </p>
          </div>
          <Button
            variant="outline"
            onClick={reset}
            className="gap-2"
            disabled={stats.correct + stats.wrong === 0}
          >
            <RotateCcw className="h-4 w-4" />
            Ulangi Latihan
          </Button>
        </CardContent>
      </Card>

      {/* Daftar soal */}
      {ordered.map((question, index) => {
        const isLocked = Boolean(locked[question.id]);
        const answer = answers[question.id];
        const answered = isQuestionAnswered(question, answer);
        return (
          <Card
            key={question.id}
            id={`soal-${index + 1}`}
            className="scroll-mt-24 overflow-hidden border-border shadow-sm"
          >
            <div className="h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-border bg-muted/20 px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-sm font-black text-primary">
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-bold">
                    {questionTypeLabel(question.question_type)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {levelLabel(question.level)}
                    {question.indicator ? ` • ${question.indicator}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isLocked ? (
                  <Badge className="bg-emerald-600 text-white hover:bg-emerald-700">
                    Sudah dijawab
                  </Badge>
                ) : (
                  <Badge variant="outline">Belum dijawab</Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5 px-5 py-6 sm:px-7">
              <QuestionText
                text={question.question_text}
                className="text-base font-semibold leading-[1.85] sm:text-lg"
              />

              {question.image_url && (
                <QuestionImage
                  src={question.image_url}
                  alt={question.image_alt}
                />
              )}

              {question.question_type === "pilihan_ganda" && (
                <div
                  className="space-y-3"
                  role="radiogroup"
                  aria-label={`Pilihan jawaban soal ${index + 1}`}
                >
                  {question.options.map((option) => {
                    const selected = answer === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={isLocked}
                        onClick={() =>
                          handleSingleChoice(question, option.id)
                        }
                        className={cn(
                          "flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed sm:items-center sm:p-4",
                          selected
                            ? "border-primary bg-primary/[0.07] shadow-sm"
                            : "border-border bg-card hover:border-primary/40 hover:bg-muted/50"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold",
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {option.id}
                        </span>
                        <QuestionText
                          text={option.text}
                          inline
                          className="flex-1 pt-1 text-sm leading-relaxed sm:pt-0 sm:text-base"
                        />
                        {selected && (
                          <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-primary sm:mt-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {question.question_type === "kompleks_benar_salah" && (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <ListChecks className="h-4 w-4" />
                    Nilai setiap pernyataan dengan Benar atau Salah. Soal
                    dihitung benar bila ketiga pernyataan benar semua.
                  </p>
                  {question.statements?.map((statement, statementIndex) => {
                    const picked = Array.isArray(answer)
                      ? answer[statementIndex]
                      : undefined;
                    const statementLocked =
                      isLocked || picked === "Benar" || picked === "Salah";
                    return (
                      <div
                        key={statement.id}
                        className="rounded-2xl border border-border bg-card p-4"
                      >
                        <QuestionText
                          text={`${statementIndex + 1}. ${statement.text}`}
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
                                disabled={statementLocked}
                                onClick={() =>
                                  handleTrueFalse(
                                    question,
                                    statementIndex,
                                    value
                                  )
                                }
                                className={cn(
                                  "flex-1 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed sm:flex-none sm:px-6",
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

              {question.question_type === "kompleks_jawaban_ganda" && (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <ListChecks className="h-4 w-4" />
                    Pilih semua jawaban yang benar. Soal dihitung benar bila
                    pilihanmu persis sama dengan kunci.
                  </p>
                  {question.options.map((option) => {
                    const checked =
                      Array.isArray(answer) && answer.includes(option.id);
                    return (
                      <label
                        key={option.id}
                        className={cn(
                          "flex w-full cursor-pointer items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-all sm:items-center sm:p-4",
                          checked
                            ? "border-primary bg-primary/[0.07] shadow-sm"
                            : "border-border bg-card hover:border-primary/40 hover:bg-muted/50",
                          isLocked && "cursor-not-allowed opacity-80"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isLocked}
                          onChange={() =>
                            toggleMultiChoice(question, option.id)
                          }
                          aria-label={`Pilihan ${option.id}: ${option.text}`}
                          className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-emerald-600 sm:mt-0"
                        />
                        <span
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold",
                            checked
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {option.id}
                        </span>
                        <QuestionText
                          text={option.text}
                          inline
                          className="flex-1 pt-1 text-sm leading-relaxed sm:pt-0 sm:text-base"
                        />
                        {checked && (
                          <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-primary sm:mt-0" />
                        )}
                      </label>
                    );
                  })}
                  <Button
                    onClick={() => lockQuestion(question.id)}
                    disabled={
                      isLocked ||
                      !Array.isArray(answer) ||
                      answer.length === 0
                    }
                    className="w-full bg-emerald-600 font-bold text-white hover:bg-emerald-700 sm:w-auto"
                  >
                    Periksa Jawaban
                  </Button>
                </div>
              )}

              {isLocked && (
                <ExplanationBox question={question} answer={answer} />
              )}

              {!isLocked && answered && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ChevronDown className="h-3.5 w-3.5" />
                  Pembahasan muncul setelah soal ini terkunci.
                </p>
              )}
            </CardContent>
          </Card>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <p className="text-sm text-muted-foreground">
          {stats.correct + stats.wrong === stats.total && stats.total > 0
            ? `Selesai! Kamu benar ${stats.correct} dari ${stats.total} soal.`
            : `${stats.correct + stats.wrong} dari ${stats.total} soal sudah dijawab.`}
        </p>
        <Button
          variant="outline"
          onClick={reset}
          className="gap-2"
          disabled={stats.correct + stats.wrong === 0}
        >
          <RotateCcw className="h-4 w-4" />
          Ulangi Latihan
        </Button>
      </div>
    </div>
  );
}
