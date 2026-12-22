// ============================================================
// TkaQuiz — mesin kuis latihan TKA (baru).
// Alasan komponen baru: mesin ujian GradeUp yang ada hanya
// mendukung pilihan ganda tunggal, satu soal per halaman, dan
// bertimer (RPC start/submit_exam_secure). Latihan TKA GradeUp:
// 15 soal dalam satu halaman panjang, tanpa timer,
// 3 format soal (5 Pilihan Ganda + 5 Benar/Salah +
// 5 Jawaban Ganda), jawaban terkunci setelah dipilih,
// pembahasan langsung per soal, dan panel laporan skor.
// Komponen ini menerima `TkaQuestion[]` (lihat topics.ts) —
// sumber soal boleh seed lokal hari ini atau baris `questions`
// dari database besok (via `fromDbQuestion`) tanpa mengubah UI.
// Komposisi set diasumsikan sudah divalidasi pemanggil
// (`validasiKomposisiLatihan`); komponen hanya menampilkan
// rincian skor per jenis soal di panel.
// ============================================================

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Lightbulb,
  CircleHelp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { QuestionText } from "@/components/shared/question-text";
import { QuestionImage } from "@/components/shared/question-image";
import { cn } from "@/lib/utils";
import type { TkaQuestion } from "@/data/tka/topics";

type AnswerValue =
  | { type: "pilihan_ganda"; optionId: string }
  | { type: "kompleks_benar_salah"; values: Record<string, boolean> }
  | { type: "kompleks_jawaban_ganda"; optionIds: string[] };

const TYPE_LABEL: Record<TkaQuestion["question_type"], string> = {
  pilihan_ganda: "Pilihan Ganda",
  kompleks_benar_salah: "Benar / Salah",
  kompleks_jawaban_ganda: "Jawaban Ganda",
};

function isAnswerCorrect(q: TkaQuestion, answer: AnswerValue | undefined): boolean {
  if (!answer) return false;
  if (q.question_type === "pilihan_ganda" && answer.type === "pilihan_ganda") {
    return answer.optionId === q.correct_answer;
  }
  if (q.question_type === "kompleks_benar_salah" && answer.type === "kompleks_benar_salah") {
    // correct_answers sejajar statements: ["Benar","Salah","Benar"].
    return (q.statements ?? []).every(
      (s, i) => Boolean(answer.values[s.id]) === ((q.correct_answers ?? [])[i] === "Benar")
    );
  }
  if (q.question_type === "kompleks_jawaban_ganda" && answer.type === "kompleks_jawaban_ganda") {
    const correct = new Set(q.correct_answers ?? []);
    const picked = new Set(answer.optionIds);
    return (
      picked.size === correct.size &&
      [...picked].every((id) => correct.has(id))
    );
  }
  return false;
}

function ScoreDonut({
  benar,
  salah,
  belum,
}: {
  benar: number;
  salah: number;
  belum: number;
}) {
  const total = Math.max(1, benar + salah + belum);
  const r = 34;
  const c = 2 * Math.PI * r;
  const benarLen = (benar / total) * c;
  const salahLen = (salah / total) * c;
  return (
    <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`Benar ${benar}, salah ${salah}, belum dijawab ${belum}`}>
      <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="10" className="stroke-slate-200 dark:stroke-slate-700" />
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-emerald-500" strokeDasharray={`${benarLen} ${c - benarLen}`} />
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-rose-500" strokeDasharray={`${salahLen} ${c - salahLen}`} strokeDashoffset={-benarLen} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-extrabold leading-none">{benar}</span>
        <span className="text-[10px] font-semibold text-muted-foreground">benar</span>
      </div>
    </div>
  );
}

export function TkaQuiz({
  questions,
  topicTitle,
  mapelLabel,
  levelLabel,
}: {
  questions: TkaQuestion[];
  topicTitle: string;
  mapelLabel: string;
  levelLabel: string;
}) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [locked, setLocked] = useState<Record<string, boolean>>({});

  // Skor hanya dari soal terkunci: jawaban ganda yang baru
  // dicentang (belum Periksa jawaban) tidak boleh menggerakkan
  // panel skor, kalau tidak siswa bisa menebak kunci dari angka.
  const lockedCount = questions.filter((q) => locked[q.id]).length;
  const benar = useMemo(
    () =>
      questions.filter((q) => locked[q.id] && isAnswerCorrect(q, answers[q.id]))
        .length,
    [questions, answers, locked]
  );
  const salah = lockedCount - benar;
  const belum = questions.length - lockedCount;
  const selesai = questions.length > 0 && lockedCount === questions.length;
  const skor = questions.length === 0 ? 0 : Math.round((benar / questions.length) * 100);
  // Rincian skor per jenis soal (komposisi latihan: 5/5/5).
  const perJenis = useMemo(() => {
    const hasil: Record<TkaQuestion["question_type"], { benar: number; total: number }> = {
      pilihan_ganda: { benar: 0, total: 0 },
      kompleks_benar_salah: { benar: 0, total: 0 },
      kompleks_jawaban_ganda: { benar: 0, total: 0 },
    };
    for (const q of questions) {
      hasil[q.question_type].total += 1;
      if (locked[q.id] && isAnswerCorrect(q, answers[q.id]))
        hasil[q.question_type].benar += 1;
    }
    return hasil;
  }, [questions, answers, locked]);

  function reset() {
    setAnswers({});
    setLocked({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function answerPilihanGanda(q: TkaQuestion, optionId: string) {
    if (locked[q.id]) return;
    setAnswers((prev) => ({ ...prev, [q.id]: { type: "pilihan_ganda", optionId } }));
    setLocked((prev) => ({ ...prev, [q.id]: true }));
  }

  function answerBenarSalah(q: TkaQuestion, statementId: string, value: boolean) {
    if (locked[q.id]) return;
    const prev = answers[q.id];
    const values =
      prev && prev.type === "kompleks_benar_salah" ? { ...prev.values, [statementId]: value } : { [statementId]: value };
    const nextAnswer: AnswerValue = { type: "kompleks_benar_salah", values };
    const next: Record<string, AnswerValue> = { ...answers, [q.id]: nextAnswer };
    setAnswers(next);
    const allAnswered = (q.statements ?? []).every((s) => values[s.id] !== undefined);
    if (allAnswered) setLocked((prevLocked) => ({ ...prevLocked, [q.id]: true }));
  }

  function toggleJawabanGanda(q: TkaQuestion, optionId: string) {
    if (locked[q.id]) return;
    const prev = answers[q.id];
    const picked = new Set(prev && prev.type === "kompleks_jawaban_ganda" ? prev.optionIds : []);
    if (picked.has(optionId)) picked.delete(optionId);
    else picked.add(optionId);
    setAnswers((prevAnswers) => ({
      ...prevAnswers,
      [q.id]: { type: "kompleks_jawaban_ganda", optionIds: [...picked] },
    }));
  }

  function periksaJawabanGanda(q: TkaQuestion) {
    const answer = answers[q.id];
    if (!answer || answer.type !== "kompleks_jawaban_ganda" || answer.optionIds.length === 0) return;
    setLocked((prev) => ({ ...prev, [q.id]: true }));
  }

  return (
    <div className="space-y-5">
      {/* Panel laporan skor. */}
      <Card className="card-premium">
        {/* sm:p-6 wajib: CardContent bawaan "p-5 pt-0 sm:p-6 sm:pt-0"
            (pt-0 untuk sesudah CardHeader); kartu skor ini tanpa header,
            jadi tanpa sm:p-6 padding atasnya 0 di sm ke atas dan label
            "Laporan Skor" menempel/setengah keluar tepi atas kartu. */}
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <ScoreDonut benar={benar} salah={salah} belum={belum} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
              Laporan Skor — {topicTitle} · {mapelLabel} · {levelLabel}
            </p>
            <p className="mt-1 text-2xl font-extrabold tracking-tight">
              {benar} benar dari {questions.length} soal
              <span className="ml-2 text-base font-bold text-muted-foreground">({skor}%)</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Benar: {benar}</span>
              <span className="rounded-full bg-rose-100 px-2.5 py-1 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200">Salah: {salah}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200">Belum dijawab: {belum}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
                Pilihan Ganda: {perJenis.pilihan_ganda.benar}/{perJenis.pilihan_ganda.total}
              </span>
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
                Benar/Salah: {perJenis.kompleks_benar_salah.benar}/{perJenis.kompleks_benar_salah.total}
              </span>
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
                Jawaban Ganda: {perJenis.kompleks_jawaban_ganda.benar}/{perJenis.kompleks_jawaban_ganda.total}
              </span>
            </div>
          </div>
          {selesai && (
            <Button onClick={reset} variant="outline" className="shrink-0 gap-2">
              <RotateCcw className="h-4 w-4" /> Ulangi Latihan
            </Button>
          )}
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        Jawab {questions.length} soal di bawah ini (5 Pilihan Ganda, 5 Benar/Salah,
        5 Jawaban Ganda). Jawaban terkunci setelah dipilih dan pembahasannya
        langsung muncul. Tidak ada batas waktu — kerjakan dengan tenang.
      </p>

      {questions.map((q, index) => {
        const isLocked = Boolean(locked[q.id]);
        const answer = answers[q.id];
        const correct = isLocked && isAnswerCorrect(q, answer);
        // Jawaban Ganda: himpunan kunci dari correct_answers.
        // Benar/Salah: nilai yang diharapkan per pernyataan.
        const correctSet = new Set(q.correct_answers ?? []);
        const bsExpected = new Map(
          (q.statements ?? []).map((st, i) => [st.id, (q.correct_answers ?? [])[i] === "Benar"])
        );
        return (
          <Card key={q.id} className="card-premium" id={`soal-${index + 1}`}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-sm font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">
                  {index + 1}
                </span>
                <Badge variant="muted">{TYPE_LABEL[q.question_type]}</Badge>
                <Badge variant="outline">Level {q.level}</Badge>
                {isLocked &&
                  (correct ? (
                    <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Benar</Badge>
                  ) : (
                    <Badge variant="danger" className="gap-1"><XCircle className="h-3.5 w-3.5" /> Salah</Badge>
                  ))}
              </div>
              <p className="pt-1 text-xs font-semibold text-muted-foreground">
                Indikator: {q.indicator}
              </p>
              <CardTitle className="pt-1 text-base font-bold leading-[1.85] sm:text-lg">
                <QuestionText text={q.text} inline />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {q.imageUrl && (
                <QuestionImage src={q.imageUrl} alt={q.imageAlt} />
              )}

              {q.question_type === "pilihan_ganda" && (
                <div className="grid gap-2">
                  {(q.options ?? []).map((opt) => {
                    const picked = answer?.type === "pilihan_ganda" && answer.optionId === opt.id;
                    const isCorrectOpt = opt.id === q.correct_answer;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isLocked}
                        onClick={() => answerPilihanGanda(q, opt.id)}
                        aria-pressed={picked}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors",
                          isLocked && isCorrectOpt && "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100",
                          isLocked && picked && !isCorrectOpt && "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-100",
                          !isLocked && "border-border bg-card hover:border-teal-500 hover:bg-teal-50/60 dark:hover:bg-teal-950/40",
                          isLocked && !picked && !isCorrectOpt && "opacity-60"
                        )}
                      >
                        <span className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold",
                          isLocked && isCorrectOpt ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/40"
                        )}>
                          {opt.id}
                        </span>
                        <QuestionText text={opt.text} inline className="leading-relaxed" />
                      </button>
                    );
                  })}
                </div>
              )}

              {q.question_type === "kompleks_benar_salah" && (
                <div className="space-y-2">
                  {(q.statements ?? []).map((s, statementIndex) => {
                    const value = answer?.type === "kompleks_benar_salah" ? answer.values[s.id] : undefined;
                    const statementBenar = bsExpected.get(s.id) === true;
                    return (
                      <div key={s.id} className={cn(
                        "flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between",
                        isLocked && value === statementBenar && "border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/40",
                        isLocked && value !== statementBenar && "border-rose-500/60 bg-rose-50/70 dark:bg-rose-950/40"
                      )}>
                        <p className="text-sm font-medium leading-relaxed">{statementIndex + 1}. <QuestionText text={s.text} inline /></p>
                        <div className="flex shrink-0 gap-2" role="group" aria-label={`Pernyataan ${statementIndex + 1}: ${s.text}`}>
                          {([true, false] as const).map((v) => (
                            <Button
                              key={v ? "benar" : "salah"}
                              type="button"
                              size="sm"
                              variant={value === v ? (v ? "default" : "destructive") : "outline"}
                              disabled={isLocked}
                              aria-pressed={value === v}
                              onClick={() => answerBenarSalah(q, s.id, v)}
                            >
                              {v ? "Benar" : "Salah"}
                            </Button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <p className="text-xs text-muted-foreground">
                    {isLocked ? "Penilaian pernyataan terkunci." : "Nilai ketiga pernyataan di atas (Benar/Salah) untuk mengunci jawaban."}
                  </p>
                </div>
              )}

              {q.question_type === "kompleks_jawaban_ganda" && (
                <div className="space-y-2">
                  {(q.options ?? []).map((opt) => {
                    const picked = answer?.type === "kompleks_jawaban_ganda" && answer.optionIds.includes(opt.id);
                    const isCorrectOpt = correctSet.has(opt.id);
                    return (
                      <label key={opt.id} className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
                        isLocked && isCorrectOpt && "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50",
                        isLocked && picked && !isCorrectOpt && "border-rose-500 bg-rose-50 dark:bg-rose-950/50",
                        !isLocked && "border-border bg-card hover:border-teal-500",
                        isLocked && "cursor-default opacity-80"
                      )}>
                        <Checkbox
                          checked={Boolean(picked)}
                          disabled={isLocked}
                          onCheckedChange={() => toggleJawabanGanda(q, opt.id)}
                          aria-label={`Pilihan ${opt.id}: ${opt.text}`}
                        />
                        <span className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold",
                          isLocked && isCorrectOpt ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/40"
                        )}>
                          {opt.id}
                        </span>
                        <QuestionText text={opt.text} inline className="leading-relaxed" />
                      </label>
                    );
                  })}
                  {!isLocked && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => periksaJawabanGanda(q)}
                      disabled={!answer || answer.type !== "kompleks_jawaban_ganda" || answer.optionIds.length === 0}
                    >
                      Periksa jawaban
                    </Button>
                  )}
                </div>
              )}

              {isLocked && (
                <div className={cn(
                  "rounded-xl border p-4 text-sm",
                  correct
                    ? "border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40"
                    : "border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/30"
                )}>
                  <p className="flex items-center gap-2 font-bold">
                    <Lightbulb className="h-4 w-4 shrink-0" />
                    Pembahasan
                  </p>
                  <QuestionText
                    text={q.explanation || "Pembahasan belum tersedia."}
                    className="mt-1 leading-relaxed text-muted-foreground"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {selesai && (
        <Card className="card-premium">
          <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
            <CircleHelp className="h-8 w-8 text-teal-600 dark:text-emerald-400" />
            <p className="text-lg font-extrabold">
              Selesai! Skor kamu {skor}% ({benar} dari {questions.length} benar)
            </p>
            <p className="text-sm text-muted-foreground">
              {skor >= 80
                ? "Hebat! Kamu sudah menguasai topik ini. Lanjut ke materi berikutnya."
                : skor >= 60
                  ? "Bagus! Pelajari lagi pembahasan soal yang salah, lalu ulangi latihannya."
                  : "Terus berlatih! Baca lagi materinya dan perhatikan pembahasan setiap soal."}
            </p>
            <Button onClick={reset} className="gap-2">
              <RotateCcw className="h-4 w-4" /> Ulangi Latihan
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
