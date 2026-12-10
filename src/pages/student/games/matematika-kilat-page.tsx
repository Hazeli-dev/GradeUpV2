import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Flame,
  Play,
  RotateCcw,
  Timer,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
import { awardGameXp } from "@/services/game-xp.service";

/* ------------------------------------------------------------------ */
/* Matematika Kilat — soal hitung cepat lawan waktu (60 detik/ronde)   */
/* Semua soal dihasilkan lewat kode dan jawabannya dihitung di kode,    */
/* bukan hardcode. Pembagian hanya memakai pasangan yang habis dibagi,  */
/* pengurangan tidak pernah negatif, pengecoh selalu berbeda, dan soal  */
/* tidak berulang dalam satu ronde.                                     */
/* ------------------------------------------------------------------ */

type Level = 1 | 2 | 3 | 4 | 5;
type Phase = "menu" | "playing" | "finished";

type Question = {
  text: string;
  answer: number;
  options: number[];
};

const ROUND_SECONDS = 60;
const FEEDBACK_MS = 1500;

const LEVELS: {
  level: Level;
  title: string;
  description: string;
  ops: string;
}[] = [
  {
    level: 1,
    title: "Level 1",
    description: "Tambah & kurang sampai 100",
    ops: "+ −",
  },
  {
    level: 2,
    title: "Level 2",
    description: "Tambah & kurang sampai 200, kali sampai 12 × 12",
    ops: "+ − ×",
  },
  {
    level: 3,
    title: "Level 3",
    description: "Campuran sampai 500, kali & bagi lebih besar",
    ops: "+ − × ÷",
  },
  {
    level: 4,
    title: "Level 4",
    description: "Angka besar sampai 1.000",
    ops: "+ − × ÷",
  },
  {
    level: 5,
    title: "Level 5",
    description: "Master: persen, kuadrat, dan campuran sulit",
    ops: "% ² × ÷",
  },
];

function bestKey(level: Level): string {
  return `gradeup-matematika-kilat-best-${level}`;
}

function loadBestScores(): Record<Level, number> {
  const scores: Record<Level, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  try {
    ([1, 2, 3, 4, 5] as Level[]).forEach((level) => {
      const raw = window.localStorage.getItem(bestKey(level));
      const value = raw === null ? 0 : Number.parseInt(raw, 10);
      scores[level] = Number.isFinite(value) && value > 0 ? value : 0;
    });
  } catch {
    // localStorage tidak tersedia — skor terbaik tetap 0.
  }
  return scores;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 3 pengecoh yang berbeda dari jawaban benar dan berbeda satu sama lain. */
function makeOptions(answer: number): number[] {
  // Jarak pengecoh diskalakan mengikuti besar jawaban supaya tetap masuk
  // akal untuk jawaban ratusan/ribuan di level atas.
  const deltas =
    answer >= 500
      ? [10, -10, 20, -20, 50, -50, 100, -100, 5, -5, 1, -1, 200, -200]
      : answer >= 100
        ? [1, -1, 2, -2, 10, -10, 5, -5, 20, -20, 50, -50, 4, -4]
        : [1, -1, 2, -2, 10, -10, 5, -5, 3, -3, 20, -20, 4, -4];
  const decoys = shuffle(
    deltas
      .map((delta) => answer + delta)
      .filter((value) => value >= 0 && value !== answer),
  );
  const options: number[] = [answer];
  for (const value of decoys) {
    if (options.length >= 4) break;
    if (!options.includes(value)) options.push(value);
  }
  // Pengaman bila jawaban sangat kecil dan pengecoh valid kurang dari 3.
  let extra = 7;
  while (options.length < 4) {
    const value = answer + extra;
    if (!options.includes(value)) options.push(value);
    extra += 3;
  }
  return shuffle(options);
}

function generateQuestion(level: Level): Question {
  // Level 5 (master): persen, kuadrat, kali besar, bagi besar.
  if (level === 5) {
    const pattern = randInt(0, 3);
    if (pattern === 0) {
      // Persen: bilangan dasar dipilih supaya hasilnya selalu bulat.
      const percent = [10, 20, 25, 50, 75][randInt(0, 4)];
      const base =
        percent === 25 || percent === 75
          ? randInt(2, 20) * 20 // 40–400, kelipatan 20
          : randInt(3, 50) * 10; // 30–500, kelipatan 10
      const answer = (base * percent) / 100;
      return {
        text: `${percent}% dari ${base} = ?`,
        answer,
        options: makeOptions(answer),
      };
    }
    if (pattern === 1) {
      const n = randInt(3, 15);
      return { text: `${n}² = ?`, answer: n * n, options: makeOptions(n * n) };
    }
    if (pattern === 2) {
      const a = randInt(13, 40);
      const b = randInt(12, 30);
      return {
        text: `${a} × ${b} = ?`,
        answer: a * b,
        options: makeOptions(a * b),
      };
    }
    // Bagi besar: pilih pembagi dan hasil dulu — selalu habis dibagi.
    const b = randInt(4, 20);
    const answer = randInt(15, 60);
    return {
      text: `${b * answer} ÷ ${b} = ?`,
      answer,
      options: makeOptions(answer),
    };
  }

  const ops: string[] =
    level === 1
      ? ["+", "-"]
      : level === 2
        ? ["+", "-", "×"]
        : ["+", "-", "×", "÷"]; // Level 3 & 4
  const op = ops[randInt(0, ops.length - 1)];

  let a = 0;
  let b = 0;
  let answer = 0;

  if (op === "+") {
    // Jumlah dua bilangan dibatasi per level (100/200/500/1.000).
    if (level === 1) {
      a = randInt(6, 94);
      b = randInt(6, 100 - a);
    } else if (level === 2) {
      a = randInt(21, 180);
      b = randInt(11, 200 - a);
    } else if (level === 3) {
      a = randInt(51, 450);
      b = randInt(21, 500 - a);
    } else {
      a = randInt(101, 900);
      b = randInt(51, 1000 - a);
    }
    answer = a + b;
  } else if (op === "-") {
    // a selalu lebih besar dari b supaya hasil tidak negatif.
    if (level === 1) {
      a = randInt(12, 100);
      b = randInt(6, a - 1);
    } else if (level === 2) {
      a = randInt(31, 200);
      b = randInt(11, a - 1);
    } else if (level === 3) {
      a = randInt(71, 500);
      b = randInt(21, a - 1);
    } else {
      a = randInt(201, 1000);
      b = randInt(51, a - 1);
    }
    answer = a - b;
  } else if (op === "×") {
    if (level === 2) {
      a = randInt(3, 12);
      b = randInt(3, 12);
    } else if (level === 3) {
      // Dua pola: belasan/puluhan × satuan, atau dua bilangan belasan.
      if (randInt(0, 1) === 0) {
        a = randInt(12, 35);
        b = randInt(3, 9);
      } else {
        a = randInt(6, 15);
        b = randInt(6, 15);
      }
    } else {
      // Level 4: ratusan × satuan, atau puluhan × belasan/puluhan.
      if (randInt(0, 1) === 0) {
        a = randInt(101, 350);
        b = randInt(3, 9);
      } else {
        a = randInt(11, 30);
        b = randInt(11, 25);
      }
    }
    answer = a * b;
  } else {
    // Bagi: pilih pembagi dan hasil dulu, lalu kalikan — selalu habis dibagi.
    if (level === 3) {
      b = randInt(3, 12);
      answer = randInt(3, 15);
    } else {
      // Level 4
      b = randInt(3, 15);
      answer = randInt(11, 40);
    }
    a = b * answer;
  }

  return { text: `${a} ${op} ${b} = ?`, answer, options: makeOptions(answer) };
}

/**
 * Soal berikutnya yang belum pernah keluar di ronde ini. Bila soal hasil
 * generate sudah ada di `seen`, generate ulang sampai 25 kali; soal
 * terakhir tetap dipakai apa pun hasilnya supaya tidak pernah loop
 * tak berujung.
 */
function nextQuestion(level: Level, seen: Set<string>): Question {
  let question = generateQuestion(level);
  for (let attempt = 0; attempt < 25 && seen.has(question.text); attempt += 1) {
    question = generateQuestion(level);
  }
  seen.add(question.text);
  return question;
}

// Timer terisolasi (pola TimerBadge ujian): hitung mundur 100 ms hanya
// me-render kartu statistik + bilah waktu ini, bukan soal dan pilihan
// jawaban di halaman induk. Skor/streak masuk sebagai props, jadi kartu
// ikut segar setiap jawaban tanpa render ulang per tick di induk.
function RoundStatsTimer({
  score,
  streak,
  onExpire,
}: {
  score: number;
  streak: number;
  onExpire: () => void;
}) {
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  // Hitung mundur selama komponen terpasang (layar bermain); habis
  // waktu -> induk menyelesaikan ronde lewat onExpire.
  useEffect(() => {
    const timerId = window.setInterval(() => {
      setTimeLeft((prev) => Math.max(0, +(prev - 0.1).toFixed(1)));
    }, 100);
    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (timeLeft <= 0) {
      onExpireRef.current();
    }
  }, [timeLeft]);

  const timeFraction = Math.max(0, timeLeft / ROUND_SECONDS);
  const timeBarColor =
    timeLeft <= 10
      ? "bg-rose-500"
      : timeLeft <= 20
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <>
      {/* Statistik ronde */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-emerald-900/10 bg-white/90 p-3 text-center shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80">
          <p className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Trophy size={13} className="text-amber-500" /> Skor
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
            {score}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-900/10 bg-white/90 p-3 text-center shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80">
          <p className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Flame size={13} className="text-orange-500" /> Streak
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
            {streak}×
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-900/10 bg-white/90 p-3 text-center shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80">
          <p className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Timer size={13} className="text-teal-600 dark:text-teal-400" />
            Waktu
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
            {Math.ceil(timeLeft)} dtk
          </p>
        </div>
      </div>

      {/* Bilah waktu */}
      <div
        role="progressbar"
        aria-valuenow={Math.ceil(timeLeft)}
        aria-valuemin={0}
        aria-valuemax={ROUND_SECONDS}
        className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${timeBarColor}`}
          style={{ width: `${timeFraction * 100}%` }}
        />
      </div>
    </>
  );
}

export default function MatematikaKilatPage() {
  const [phase, setPhase] = useState<Phase>("menu");
  const [level, setLevel] = useState<Level>(1);
  const [question, setQuestion] = useState<Question>(() => generateQuestion(1));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [bestScores, setBestScores] = useState<Record<Level, number>>(loadBestScores);
  const [newBest, setNewBest] = useState(false);
  const [xpAwarded, setXpAwarded] = useState(0);

  const phaseRef = useRef<Phase>("menu");
  // Penjaga agar XP hanya diminta sekali per ronde.
  const xpRequestedRef = useRef(false);
  const feedbackTimerRef = useRef<number | undefined>(undefined);
  // Teks soal yang sudah keluar di ronde berjalan (anti soal berulang).
  const seenQuestionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== undefined) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const finishRound = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    const best = bestScores[level] ?? 0;
    if (score > best) {
      setNewBest(true);
      const next = { ...bestScores, [level]: score };
      setBestScores(next);
      try {
        window.localStorage.setItem(bestKey(level), String(score));
      } catch {
        // localStorage tidak tersedia — skor terbaik sesi ini tetap tampil.
      }
    }
    setPhase("finished");

    // Minta XP ronde ini ke server, sekali saja per ronde. Jumlah XP
    // dihitung server; kegagalan tidak mengganggu layar hasil.
    if (!xpRequestedRef.current && score > 0) {
      xpRequestedRef.current = true;
      void awardGameXp("matematika-kilat", score).then((xp) => {
        if (xp > 0) setXpAwarded(xp);
      });
    }
  }, [bestScores, level, score]);

  function startRound(selectedLevel: Level) {
    if (feedbackTimerRef.current !== undefined) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = undefined;
    }
    setLevel(selectedLevel);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setCorrectCount(0);
    setWrongCount(0);
    setSelected(null);
    setFeedback(null);
    setNewBest(false);
    setXpAwarded(0);
    xpRequestedRef.current = false;
    seenQuestionsRef.current = new Set();
    setQuestion(nextQuestion(selectedLevel, seenQuestionsRef.current));
    setPhase("playing");
  }

  function chooseOption(value: number) {
    if (phase !== "playing" || selected !== null) return;
    const correct = value === question.answer;
    setSelected(value);
    setFeedback(correct ? "correct" : "wrong");

    if (correct) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setBestStreak((prev) => Math.max(prev, nextStreak));
      // Benar +10 poin; streak 3+ memberi bonus +5 per jawaban benar.
      setScore((prev) => prev + 10 + (nextStreak >= 3 ? 5 : 0));
      setCorrectCount((prev) => prev + 1);
    } else {
      setStreak(0);
      setWrongCount((prev) => prev + 1);
    }

    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = undefined;
      if (phaseRef.current !== "playing") return;
      setSelected(null);
      setFeedback(null);
      setQuestion(nextQuestion(level, seenQuestionsRef.current));
    }, FEEDBACK_MS);
  }

  const levelInfo =
    LEVELS.find((item) => item.level === level) ?? LEVELS[0];
  // Saat umpan balik tampil, hitungan benar/salah sudah termasuk soal
  // yang baru dijawab, jadi nomor soal tidak ditambah 1.
  const questionNumber = correctCount + wrongCount + (feedback === null ? 1 : 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      {/* Kembali ke hub */}
      <Link
        to="/dashboard/games"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400"
      >
        <ArrowLeft size={17} /> Kembali ke Games
      </Link>

      {/* ============ LAYAR MULAI ============ */}
      {phase === "menu" && (
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-3xl border border-emerald-300/20 bg-gradient-to-br from-[#0b2418] via-[#0f3d29] to-[#14533a] p-6 text-white shadow-[0_30px_80px_-40px_rgba(6,78,59,0.7)] md:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(52,211,153,0.22),transparent_55%)]"
            />
            <div className="relative">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 text-amber-300">
                  <Zap size={26} />
                </span>
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
                    Matematika Kilat
                  </h1>
                  <p className="text-sm text-emerald-100/80">
                    Hitung cepat, kumpulkan poin!
                  </p>
                </div>
              </div>
              <p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/85">
                Jawab soal hitung secepat mungkin dalam 60 detik. Jawaban
                benar bernilai +10 poin, dan 3 jawaban benar beruntun memberi
                bonus +5 poin setiap kali. Jawaban salah memutus streak, tapi
                tidak mengurangi poin.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-emerald-900/10 bg-white/90 p-5 shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80 md:p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Pilih Level
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {LEVELS.map((item) => {
                const active = level === item.level;
                return (
                  <button
                    key={item.level}
                    type="button"
                    onClick={() => setLevel(item.level)}
                    aria-pressed={active}
                    className={`rounded-2xl border-2 p-4 text-left transition-all active:scale-[0.98] ${
                      active
                        ? "border-emerald-500 bg-emerald-50 shadow-md dark:border-emerald-400 dark:bg-emerald-950/50"
                        : "border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-600"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                      <Calculator
                        size={18}
                        className="text-emerald-600 dark:text-emerald-400"
                      />
                      {item.title}
                    </span>
                    <span className="mt-1.5 block text-xs leading-5 text-slate-600 dark:text-slate-400">
                      {item.description}
                    </span>
                    <span className="mt-2 block text-lg font-black tracking-wide text-slate-400 dark:text-slate-500">
                      {item.ops}
                    </span>
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-500/20 dark:bg-amber-950/40 dark:text-amber-300">
                      <Trophy size={13} />
                      Terbaik: {bestScores[item.level] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => startRound(level)}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3.5 text-base font-bold text-white shadow-md shadow-teal-700/20 transition-all hover:bg-teal-800 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 sm:w-auto"
            >
              <Play size={18} fill="currentColor" />
              Mulai Main
            </button>
          </div>
        </div>
      )}

      {/* ============ LAYAR BERMAIN ============ */}
      {phase === "playing" && (
        <div className="space-y-5">
          <RoundStatsTimer
            score={score}
            streak={streak}
            onExpire={finishRound}
          />

          {/* Soal */}
          <div className="rounded-3xl border border-emerald-900/10 bg-white/90 p-5 text-center shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80 md:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Soal {questionNumber} • {levelInfo.title}
              {streak >= 3 && (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-600 ring-1 ring-inset ring-orange-500/20 dark:bg-orange-950/40 dark:text-orange-300">
                  <Flame size={12} /> Streak {streak}× — bonus +5
                </span>
              )}
            </p>
            <p className="mt-4 text-4xl font-black tracking-tight text-slate-900 dark:text-white md:text-5xl lg:text-6xl">
              {question.text}
            </p>

            <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {question.options.map((option) => {
                const isChosen = selected === option;
                const isAnswer = option === question.answer;
                let buttonClass =
                  "border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40";
                if (feedback !== null) {
                  if (isAnswer) {
                    buttonClass =
                      "border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-500";
                  } else if (isChosen) {
                    buttonClass =
                      "border-rose-500 bg-rose-500 text-white dark:border-rose-400 dark:bg-rose-500";
                  } else {
                    buttonClass =
                      "border-slate-200 bg-white opacity-50 dark:border-slate-700 dark:bg-slate-900";
                  }
                }
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => chooseOption(option)}
                    disabled={feedback !== null}
                    className={`min-h-20 rounded-2xl border-2 px-4 py-4 text-2xl font-extrabold text-slate-900 transition-all active:scale-[0.97] dark:text-white md:min-h-24 md:text-3xl ${buttonClass}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <div aria-live="polite" className="mt-5 min-h-7">
              {feedback === "correct" && (
                <p className="inline-flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 size={19} />
                  Benar! +10{streak >= 3 ? " +5 bonus streak" : ""} poin
                </p>
              )}
              {feedback === "wrong" && (
                <p className="inline-flex items-center gap-2 font-bold text-rose-600 dark:text-rose-400">
                  <XCircle size={19} />
                  Salah — jawaban benar: {question.answer}
                </p>
              )}
            </div>
          </div>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Benar {correctCount} • Salah {wrongCount} • Skor terbaik{" "}
            {levelInfo.title}: {bestScores[level] ?? 0}
          </p>
        </div>
      )}

      {/* ============ LAYAR SELESAI ============ */}
      {phase === "finished" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-emerald-900/10 bg-white/90 p-6 text-center shadow-sm dark:border-emerald-400/10 dark:bg-slate-900/80 md:p-8">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-500 ring-1 ring-inset ring-amber-500/20 dark:bg-amber-950/40">
              <Trophy size={32} />
            </span>
            <h2 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
              Waktu Habis!
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Ronde {levelInfo.title} selesai — kerja bagus!
            </p>
            {newBest && (
              <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:bg-amber-950/40 dark:text-amber-300">
                <Zap size={13} /> Skor terbaik baru!
              </p>
            )}
            <p className="mt-4 text-5xl font-black text-teal-700 dark:text-emerald-400">
              {score}
            </p>
            <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">
              Skor akhir
            </p>
            {xpAwarded > 0 && (
              <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Zap size={13} /> +{xpAwarded} XP masuk ke profilmu
              </p>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-emerald-50/80 p-3 dark:bg-emerald-950/40">
                <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {correctCount}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Benar
                </p>
              </div>
              <div className="rounded-2xl bg-rose-50/80 p-3 dark:bg-rose-950/30">
                <p className="text-2xl font-black text-rose-600 dark:text-rose-300">
                  {wrongCount}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Salah
                </p>
              </div>
              <div className="rounded-2xl bg-orange-50/80 p-3 dark:bg-orange-950/30">
                <p className="text-2xl font-black text-orange-600 dark:text-orange-300">
                  {bestStreak}×
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Streak terbaik
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50/80 p-3 dark:bg-amber-950/30">
                <p className="text-2xl font-black text-amber-600 dark:text-amber-300">
                  {bestScores[level] ?? 0}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Skor terbaik
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => startRound(level)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white shadow-md shadow-teal-700/20 transition-all hover:bg-teal-800 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <RotateCcw size={16} />
                Main Lagi
              </button>
              <Link
                to="/dashboard/games"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ArrowLeft size={16} />
                Kembali ke Games
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
