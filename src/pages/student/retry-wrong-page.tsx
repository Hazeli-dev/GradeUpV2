import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Lightbulb,
  RotateCcw,
  Target,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import {
  isLoadTimeout,
  LOAD_TIMEOUT_MS,
  withTimeout,
} from "@/lib/with-timeout";
import { QuestionText } from "@/components/shared/question-text";
import { QuestionImage } from "@/components/shared/question-image";
import { cn } from "@/lib/utils";

/**
 * Ulangi Soal yang Salah.
 *
 * Soal diambil dari RPC get_my_wrong_questions: soal yang dijawab
 * salah pada detail ujian tersimpan milik siswa sendiri (maks 50
 * ujian selesai terakhir), deduplikasi per soal, maks 10 per sesi.
 * Soal yang sudah benar saat diulang ditandai tuntas lewat penanda
 * lokal per pengguna (hemat database) dan tidak muncul lagi di
 * sesi berikutnya. Hasil ujian asli tidak diubah, tanpa XP ujian.
 */

interface WrongQuestion {
  question_id: string;
  category: string | null;
  question_text: string;
  options: { id: string; text: string }[];
  correct_answer: string;
  explanation: string | null;
  image_url: string | null;
  image_alt: string | null;
  exam_title: string | null;
  last_wrong_at: string;
}

interface WrongPayload {
  has_attempts: boolean;
  has_detail: boolean;
  total_wrong: number;
  questions: WrongQuestion[];
}

const SESSION_LIMIT = 10;

function masteredKey(userId: string) {
  return `gradeup-retry-mastered-${userId}`;
}

function readMastered(userId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(masteredKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

function saveMastered(userId: string, mastered: Set<string>) {
  try {
    window.localStorage.setItem(
      masteredKey(userId),
      JSON.stringify([...mastered].slice(-500)),
    );
  } catch {
    // Penanda lokal gagal disimpan: sesi tetap berjalan.
  }
}

export default function RetryWrongPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<WrongPayload | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [mastered, setMastered] = useState<Set<string>>(new Set());
  // Daftar soal dibekukan selama satu sesi. Jangan diturunkan ulang
  // dari `mastered`: jawaban benar menandai soal aktif sebagai tuntas,
  // dan filter turunan akan membuang soal itu seketika sehingga soal
  // berikutnya bergeser masuk dengan pilihan lama masih melekat
  // (umpan balik hilang, soal berikutnya tampak sudah terjawab).
  const [sessionQuestions, setSessionQuestions] = useState<WrongQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  // Penanda percobaan muat terakhir. Panggilan Supabase tidak punya
  // batas waktu bawaan, jadi tiap panggilan dibungkus withTimeout:
  // koneksi menggantung berubah jadi error jujur + Coba Lagi, bukan
  // skeleton abadi. Hasil percobaan lama yang datang terlambat
  // (setelah timeout / setelah Coba Lagi) diabaikan.
  const loadAttemptRef = useRef(0);

  const load = useCallback(async () => {
    const attempt = ++loadAttemptRef.current;
    const isCurrent = () => loadAttemptRef.current === attempt;
    // Satu tenggat 15 detik untuk seluruh muat data, bukan per
    // panggilan: sisa waktu diteruskan ke panggilan berikutnya.
    const deadline = Date.now() + LOAD_TIMEOUT_MS;
    const remaining = () => Math.max(1, deadline - Date.now());
    setLoading(true);
    setError(null);
    try {
      const {
        data: { user },
      } = await withTimeout(supabase.auth.getUser(), remaining());
      if (!isCurrent()) return;
      const uid = user?.id ?? null;
      setUserId(uid);
      const masteredNow = uid ? readMastered(uid) : new Set<string>();
      setMastered(masteredNow);

      const { data, error: rpcError } = await withTimeout(
        supabase.rpc("get_my_wrong_questions", { p_limit: SESSION_LIMIT }),
        remaining(),
      );
      if (!isCurrent()) return;
      if (rpcError) throw rpcError;

      const loaded = data as WrongPayload;
      setPayload(loaded);
      setSessionQuestions(
        loaded.questions.filter(
          (question) => !masteredNow.has(question.question_id),
        ),
      );
      setIndex(0);
      setPicked(null);
      setScore(0);
      setFinished(false);
    } catch (err) {
      if (!isCurrent()) return;
      console.error("Gagal memuat soal yang salah:", err);
      setError(
        isLoadTimeout(err)
          ? "Memuat soal terlalu lama dan dihentikan. Periksa koneksimu lalu tekan Coba Lagi."
          : "Soal yang salah belum bisa dimuat. Periksa koneksimu lalu coba lagi.",
      );
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const current = sessionQuestions[index] ?? null;
  const masteredInSession = useMemo(
    () =>
      (payload?.questions ?? []).filter((question) =>
        mastered.has(question.question_id),
      ).length,
    [payload, mastered],
  );

  const pick = (optionId: string) => {
    if (!current || picked) return;
    setPicked(optionId);
    if (optionId === current.correct_answer) {
      setScore((value) => value + 1);
      if (userId) {
        setMastered((previous) => {
          const next = new Set(previous);
          next.add(current.question_id);
          saveMastered(userId, next);
          return next;
        });
      }
    }
  };

  const next = () => {
    // Pindah soal hanya sesudah siswa menjawab dan menekan tombol ini.
    if (!picked) return;
    if (index + 1 >= sessionQuestions.length) {
      setFinished(true);
    } else {
      setIndex(index + 1);
      setPicked(null);
    }
  };

  const restart = (includeMastered: boolean) => {
    const all = payload?.questions ?? [];
    setSessionQuestions(
      includeMastered
        ? all
        : all.filter((question) => !mastered.has(question.question_id)),
    );
    setIndex(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  };

  if (loading) return <PageSkeleton />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const empty = !payload || payload.questions.length === 0;
  const allMastered =
    !empty && sessionQuestions.length === 0 && !finished;

  return (
    <div className="relative space-y-6 pb-8">
      <div className="flex flex-col gap-3">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link to="/dashboard/results">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke Hasil Belajar
          </Link>
        </Button>
        <PageHeader
          title="Ulangi Soal yang Salah"
          description="Latihan dari soal yang pernah kamu jawab salah. Jawab benar untuk menuntaskannya."
        />
      </div>

      {empty ? (
        <Card className="rounded-3xl p-6">
          <EmptyState
            title={
              !payload?.has_attempts
                ? "Belum ada ujian yang selesai"
                : !payload?.has_detail
                  ? "Detail jawaban sudah melewati masa simpan"
                  : "Tidak ada soal salah. Hebat!"
            }
            description={
              !payload?.has_attempts
                ? "Selesaikan satu paket ujian dulu, lalu soal yang salah akan muncul di sini untuk dilatih lagi."
                : !payload?.has_detail
                  ? "Detail jawaban ujian lamamu sudah tidak tersimpan, jadi soal salahnya tidak bisa ditampilkan. Kerjakan ujian baru untuk mulai lagi."
                  : "Semua soal yang kamu jawab pada ujian tersimpan sudah benar. Pertahankan!"
            }
          />
          <div className="mt-4 flex justify-center">
            <Button asChild>
              <Link to="/dashboard/exams">
                <ClipboardList className="mr-2 h-4 w-4" />
                Ke Paket Ujian
              </Link>
            </Button>
          </div>
        </Card>
      ) : finished ? (
        <Card className="rounded-3xl border-emerald-400/30 bg-gradient-to-br from-emerald-50 to-teal-50 p-6 text-center dark:from-emerald-950/50 dark:to-teal-950/40 sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <Target className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-2xl font-black">
            Skor sesi ini: {score} dari {sessionQuestions.length}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-muted-foreground">
            {score === sessionQuestions.length
              ? "Semua soal berhasil kamu tuntaskan. Kerja bagus!"
              : "Soal yang sudah benar ditandai tuntas dan tidak muncul lagi. Yang masih salah bisa kamu ulangi kapan saja."}
          </p>
          {payload.total_wrong > sessionQuestions.length && (
            <p className="mt-2 text-xs text-muted-foreground">
              Masih ada {payload.total_wrong - masteredInSession} soal salah
              lain dari ujianmu yang menunggu dilatih.
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={() => void load()}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Sesi Berikutnya
            </Button>
            <Button asChild variant="outline">
              <Link to="/dashboard/results">Ke Hasil Belajar</Link>
            </Button>
          </div>
        </Card>
      ) : allMastered ? (
        <Card className="rounded-3xl p-6">
          <EmptyState
            title="Semua soal salah di sesi ini sudah tuntas"
            description="Kamu sudah menjawab benar soal-soal ini saat mengulang. Muat sesi berikutnya untuk soal salah lainnya, atau ulangi lagi untuk memastikan."
          />
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Button onClick={() => void load()}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Sesi Berikutnya
            </Button>
            <Button variant="outline" onClick={() => restart(true)}>
              Ulangi Lagi Soal Ini
            </Button>
          </div>
        </Card>
      ) : current ? (
        <Card key={current.question_id} className="rounded-3xl p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                Soal {index + 1} dari {sessionQuestions.length}
              </Badge>
              {current.category && (
                <Badge variant="muted">{current.category}</Badge>
              )}
              {current.exam_title && (
                <span className="text-xs text-muted-foreground">
                  dari {current.exam_title}
                </span>
              )}
            </div>
            <span className="text-xs font-semibold text-muted-foreground">
              Benar: {score}
            </span>
          </div>

          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{
                width: `${((index + (picked ? 1 : 0)) / sessionQuestions.length) * 100}%`,
              }}
            />
          </div>

          <QuestionText
            text={current.question_text}
            className="mt-6 text-base font-bold leading-relaxed sm:text-lg"
          />

          {current.image_url && (
            <QuestionImage
              key={current.question_id}
              src={current.image_url}
              alt={current.image_alt}
              className="mt-4"
            />
          )}

          <div className="mt-5 grid gap-3">
            {current.options.map((option) => {
              const isPicked = picked === option.id;
              const isCorrect = option.id === current.correct_answer;
              return (
                <button
                  key={`${current.question_id}-${option.id}`}
                  type="button"
                  disabled={Boolean(picked)}
                  onClick={() => pick(option.id)}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border p-4 text-left text-sm leading-relaxed transition",
                    !picked &&
                      "hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40",
                    picked &&
                      isCorrect &&
                      "border-emerald-500 bg-emerald-500/10 font-semibold",
                    picked &&
                      isPicked &&
                      !isCorrect &&
                      "border-rose-500 bg-rose-500/10 font-semibold",
                    picked &&
                      !isPicked &&
                      !isCorrect &&
                      "opacity-60",
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {option.id}
                  </span>
                  <QuestionText text={option.text} inline />
                  {picked && isCorrect && (
                    <CheckCircle2 className="ml-auto h-5 w-5 shrink-0 text-emerald-600" />
                  )}
                  {picked && isPicked && !isCorrect && (
                    <XCircle className="ml-auto h-5 w-5 shrink-0 text-rose-600" />
                  )}
                </button>
              );
            })}
          </div>

          {picked && (
            <div
              className={cn(
                "mt-5 rounded-2xl p-4 text-sm leading-7",
                picked === current.correct_answer
                  ? "bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100"
                  : "bg-amber-50 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100",
              )}
            >
              <p className="font-black">
                {picked === current.correct_answer
                  ? "Benar! Soal ini tuntas."
                  : "Belum tepat, tidak apa-apa. Soal ini akan muncul lagi nanti."}
              </p>
              {current.explanation && (
                <p className="mt-1 flex gap-2">
                  <Lightbulb className="mt-1 h-4 w-4 shrink-0" />
                  <QuestionText text={current.explanation} />
                </p>
              )}
              <Button className="mt-4" onClick={next}>
                {index + 1 >= sessionQuestions.length
                  ? "Lihat Skor"
                  : "Soal Berikutnya"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}
