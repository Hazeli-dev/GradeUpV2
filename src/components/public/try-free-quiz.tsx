import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Gift, RotateCcw, Sparkles, XCircle } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { QuestionText } from "@/components/shared/question-text";

/**
 * Coba Soal Gratis di beranda.
 *
 * Soal berasal dari bank demo khusus di berkas ini, BUKAN dari bank
 * soal ujian/materi: paket ujian selain jatah coba TKA berstatus Premium dan
 * kursus gratis hanya ada di SD fase awal, jadi mengambil soal nyata
 * untuk semua jenjang akan membocorkan konten Premium. Setiap soal
 * demo di bawah diverifikasi manual (soal, kunci, pembahasan).
 *
 * Tanpa login dan tanpa menyimpan jawaban pengunjung ke database.
 */

interface DemoQuestion {
  subject: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface QuizGroup {
  id: string;
  label: string;
  description: string;
  questions: DemoQuestion[];
}

const GROUPS: QuizGroup[] = [
  {
    id: "sd-rendah",
    label: "SD Kelas 1–3",
    description: "Berhitung dan membaca dasar",
    questions: [
      { subject: "Matematika", question: "7 + 5 = …", options: ["10", "11", "12", "13"], answer: 2, explanation: "7 ditambah 5 sama dengan 12." },
      { subject: "Matematika", question: "15 − 6 = …", options: ["8", "9", "10", "11"], answer: 1, explanation: "15 dikurang 6 sama dengan 9." },
      { subject: "Bahasa Indonesia", question: "Huruf pertama pada kata “Buku” adalah …", options: ["U", "K", "B", "A"], answer: 2, explanation: "Kata “Buku” diawali huruf B." },
      { subject: "IPA", question: "Warna daun yang sehat pada umumnya adalah …", options: ["Merah", "Hijau", "Biru", "Hitam"], answer: 1, explanation: "Daun sehat berwarna hijau karena mengandung klorofil." },
      { subject: "Matematika", question: "3 × 4 = …", options: ["7", "10", "12", "14"], answer: 2, explanation: "3 × 4 artinya 4 + 4 + 4 = 12." },
      { subject: "Bahasa Indonesia", question: "Lawan kata “besar” adalah …", options: ["Tinggi", "Kecil", "Lebar", "Panjang"], answer: 1, explanation: "Lawan kata besar adalah kecil." },
    ],
  },
  {
    id: "sd-tinggi",
    label: "SD Kelas 4–6",
    description: "Pecahan, bangun datar, dan wawasan",
    questions: [
      { subject: "Matematika", question: "24 : 6 = …", options: ["3", "4", "5", "6"], answer: 1, explanation: "6 × 4 = 24, jadi 24 : 6 = 4." },
      { subject: "Matematika", question: "Setengah dari 20 adalah …", options: ["5", "10", "15", "40"], answer: 1, explanation: "20 dibagi 2 sama dengan 10." },
      { subject: "Matematika", question: "Keliling persegi dengan sisi 5 cm adalah …", options: ["10 cm", "15 cm", "20 cm", "25 cm"], answer: 2, explanation: "Keliling persegi = 4 × sisi = 4 × 5 = 20 cm." },
      { subject: "IPS", question: "Ibu kota negara Indonesia adalah …", options: ["Bandung", "Surabaya", "Jakarta", "Semarang"], answer: 2, explanation: "Ibu kota Indonesia adalah Jakarta." },
      { subject: "Matematika", question: "125 + 375 = …", options: ["400", "450", "500", "550"], answer: 2, explanation: "125 + 375 = 500." },
      { subject: "Bahasa Indonesia", question: "Kata yang menunjukkan kegiatan adalah …", options: ["Meja", "Cantik", "Berlari", "Di"], answer: 2, explanation: "“Berlari” adalah kata kerja karena menunjukkan kegiatan." },
    ],
  },
  {
    id: "smp",
    label: "SMP",
    description: "Aljabar dan sains dasar",
    questions: [
      { subject: "Matematika", question: "3² + 4² = …", options: ["12", "25", "49", "7"], answer: 1, explanation: "3² = 9 dan 4² = 16, jumlahnya 25." },
      { subject: "Matematika", question: "Jika x + 7 = 15, maka x = …", options: ["6", "7", "8", "22"], answer: 2, explanation: "x = 15 − 7 = 8." },
      { subject: "IPA", question: "Gas yang dihasilkan tumbuhan saat fotosintesis adalah …", options: ["Karbon dioksida", "Oksigen", "Nitrogen", "Hidrogen"], answer: 1, explanation: "Fotosintesis menghasilkan oksigen yang dilepas ke udara." },
      { subject: "Bahasa Indonesia", question: "Sinonim kata “gembira” adalah …", options: ["Sedih", "Senang", "Marah", "Lelah"], answer: 1, explanation: "Gembira berarti senang." },
      { subject: "Matematika", question: "20% dari 150 adalah …", options: ["20", "25", "30", "35"], answer: 2, explanation: "20% × 150 = 30." },
      { subject: "IPA", question: "Organ tubuh yang memompa darah ke seluruh tubuh adalah …", options: ["Paru-paru", "Hati", "Jantung", "Ginjal"], answer: 2, explanation: "Jantung memompa darah ke seluruh tubuh." },
    ],
  },
  {
    id: "sma",
    label: "SMA",
    description: "Kalkulus dan peluang dasar",
    questions: [
      { subject: "Matematika", question: "Turunan dari f(x) = x² adalah …", options: ["x", "2x", "x²", "2"], answer: 1, explanation: "Turunan x² adalah 2x." },
      { subject: "Matematika", question: "Nilai log₁₀ 1000 adalah …", options: ["2", "3", "10", "100"], answer: 1, explanation: "10³ = 1000, jadi log₁₀ 1000 = 3." },
      { subject: "Biologi", question: "DNA adalah singkatan dari …", options: ["Deoxyribonucleic Acid", "Diribonucleic Acid", "Deoxyribose Nucleic Atom", "Dual Nucleic Acid"], answer: 0, explanation: "DNA singkatan dari Deoxyribonucleic Acid (asam deoksiribonukleat)." },
      { subject: "Matematika", question: "Peluang muncul mata 6 pada satu lemparan dadu adalah …", options: ["1/2", "1/3", "1/6", "6"], answer: 2, explanation: "Satu sisi bermata 6 dari 6 sisi, peluangnya 1/6." },
      { subject: "Matematika", question: "Nilai sin 90° adalah …", options: ["0", "1/2", "1", "√2"], answer: 2, explanation: "Sin 90° = 1." },
      { subject: "Matematika", question: "Nilai limit (x² − 1)/(x − 1) saat x mendekati 1 adalah …", options: ["0", "1", "2", "Tidak ada"], answer: 2, explanation: "(x² − 1)/(x − 1) = x + 1, saat x → 1 nilainya 2." },
    ],
  },
];

function pickThree(group: QuizGroup, avoidKey: string): DemoQuestion[] {
  const pool = [...group.questions];
  for (let attempt = 0; attempt < 12; attempt++) {
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    if (shuffled.map((q) => q.question).join("|") !== avoidKey) return shuffled;
  }
  return pool.slice(0, 3);
}

interface PromoStatus {
  enabled: boolean;
  quota: number;
  remaining: number;
}

export function TryFreeQuiz() {
  const [group, setGroup] = useState<QuizGroup | null>(null);
  const [questions, setQuestions] = useState<DemoQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [promo, setPromo] = useState<PromoStatus | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setLoggedIn(Boolean(data.session?.user));
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!finished) return;
    let cancelled = false;
    void supabase.rpc("get_first100_promo_public_status").then(({ data, error }) => {
      if (!cancelled && !error && data) setPromo(data as PromoStatus);
    });
    return () => { cancelled = true; };
  }, [finished]);

  const current = questions[index];
  const progress = useMemo(
    () => (questions.length ? ((index + (picked !== null ? 1 : 0)) / questions.length) * 100 : 0),
    [index, picked, questions.length],
  );

  function start(selected: QuizGroup) {
    setGroup(selected);
    setQuestions(pickThree(selected, ""));
    setIndex(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  }

  function retry() {
    if (!group) return;
    setQuestions(pickThree(group, questions.map((q) => q.question).join("|")));
    setIndex(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  }

  function choose(option: number) {
    if (picked !== null || !current) return;
    setPicked(option);
    if (option === current.answer) setScore((value) => value + 1);
  }

  function next() {
    // Pindah soal hanya sesudah pengunjung menjawab dan menekan tombol ini.
    if (picked === null) return;
    if (index + 1 >= questions.length) {
      setFinished(true);
    } else {
      setIndex(index + 1);
      setPicked(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl rounded-[2rem] border border-emerald-200/80 bg-white/90 p-6 shadow-[0_30px_70px_-35px_rgba(6,78,59,0.5)] backdrop-blur dark:border-emerald-900/50 dark:bg-slate-950/70 sm:p-8">
      {!group && (
        <div className="text-center">
          <p className="text-sm font-semibold text-teal-700 dark:text-emerald-300">
            Tanpa daftar, langsung coba
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {GROUPS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => start(item)}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-4 text-left transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-100/80 dark:border-emerald-900 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60"
              >
                <span className="block font-black text-teal-900 dark:text-emerald-100">{item.label}</span>
                <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{item.description}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            3 soal pilihan ganda dengan pembahasan langsung.
          </p>
        </div>
      )}

      {group && !finished && current && (
        <div key={`${index}-${current.question}`}>
          <div className="flex items-center justify-between text-xs font-bold text-teal-800 dark:text-emerald-200">
            <span>{group.label} · {current.subject}</span>
            <span>Soal {index + 1} dari {questions.length}</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950">
            <div className="h-full rounded-full bg-teal-600 transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
          <QuestionText
            text={current.question}
            className="mt-6 text-lg font-extrabold leading-relaxed text-slate-900 dark:text-white sm:text-xl"
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {current.options.map((option, optionIndex) => {
              const isAnswer = optionIndex === current.answer;
              const isPicked = optionIndex === picked;
              const stateClass = picked === null
                ? "border-emerald-200 bg-white hover:border-teal-500 hover:bg-emerald-50 dark:border-emerald-900 dark:bg-slate-900 dark:hover:bg-emerald-950"
                : isAnswer
                  ? "border-emerald-500 bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50"
                  : isPicked
                    ? "border-rose-400 bg-rose-50 text-rose-950 dark:bg-rose-950 dark:text-rose-50"
                    : "border-slate-200 bg-white opacity-70 dark:border-slate-800 dark:bg-slate-900";
              return (
                <button
                  key={`${index}-${optionIndex}-${option}`}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => choose(optionIndex)}
                  className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left font-semibold transition ${stateClass}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-black text-white">
                    {String.fromCharCode(65 + optionIndex)}
                  </span>
                  <QuestionText text={option} inline />
                  {picked !== null && isAnswer && <CheckCircle2 className="ml-auto h-5 w-5 text-emerald-600" />}
                  {picked !== null && isPicked && !isAnswer && <XCircle className="ml-auto h-5 w-5 text-rose-500" />}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className={`mt-5 rounded-2xl px-5 py-4 text-sm leading-6 ${picked === current.answer ? "bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100" : "bg-amber-50 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100"}`}>
              <p className="font-black">{picked === current.answer ? "Benar! 🎉" : "Belum tepat, tidak apa-apa."}</p>
              <QuestionText text={current.explanation} className="mt-1" />
              <button
                type="button"
                onClick={next}
                className="mt-4 inline-flex h-10 items-center rounded-xl bg-teal-700 px-5 font-bold text-white transition hover:bg-teal-800"
              >
                {index + 1 >= questions.length ? "Lihat Hasil" : "Soal Berikutnya"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {group && finished && (
        <div className="text-center">
          <Sparkles className="mx-auto h-10 w-10 text-teal-600 dark:text-emerald-300" />
          <p className="mt-3 text-2xl font-black text-slate-900 dark:text-white">
            Skormu {score} dari {questions.length}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-300">
            {score === questions.length
              ? "Hebat, semua benar! Di GradeUp ada materi terstruktur dan ribuan soal latihan sesuai kelasmu."
              : "Bagus sudah mencoba! Di GradeUp kamu bisa berlatih pelan-pelan dengan materi dan pembahasan sesuai kelasmu."}
          </p>
          {promo?.enabled && promo.remaining > 0 && !loggedIn && (
            <p className="mx-auto mt-4 flex max-w-md items-center justify-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-teal-900 dark:bg-emerald-950 dark:text-emerald-100">
              <Gift className="h-5 w-5 shrink-0" />
              {promo.quota} pendaftar pertama gratis Premium 1 bulan — kuotanya tinggal sedikit lagi.
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={retry}
              className="inline-flex h-11 items-center rounded-xl border border-teal-700 px-5 font-bold text-teal-800 transition hover:bg-emerald-50 dark:border-emerald-400 dark:text-emerald-200 dark:hover:bg-emerald-950"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Coba Lagi
            </button>
            <Link
              to={loggedIn ? "/dashboard" : "/register"}
              className="inline-flex h-11 items-center rounded-xl bg-teal-700 px-6 font-bold text-white shadow-lg shadow-teal-700/25 transition hover:-translate-y-0.5 hover:bg-teal-800"
            >
              {loggedIn ? "Ke Dashboard" : "Daftar Gratis"}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => { setGroup(null); setFinished(false); }}
              className="h-11 px-3 font-semibold text-slate-600 underline-offset-4 hover:underline dark:text-slate-300"
            >
              Ganti Jenjang
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
