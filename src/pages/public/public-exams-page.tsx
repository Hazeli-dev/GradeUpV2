
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { FilterSelect } from "@/components/shared/filter-select";
import { ExamCard } from "@/components/shared/exam-card";
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/states";
import { useAsync } from "@/hooks/use-async";
import { useGuestGate } from "@/hooks/use-guest-gate";
import {
  listExams,
  searchCatalog,
  searchExamToExamPackage,
} from "@/services/catalog.service";
import type { ExamPackage } from "@/types";
import { DIFFICULTIES, LEVELS } from "@/constants";

/* ------------------------------------------------------------------ */
/* Dekorasi visual                                                     */
/* ------------------------------------------------------------------ */

const patternLine =
  "[--gu-line:rgba(13,148,136,0.16)] dark:[--gu-line:rgba(45,212,191,0.12)]";
const patternDot =
  "[--gu-dot:rgba(13,148,136,0.4)] dark:[--gu-dot:rgba(94,234,212,0.26)]";

function CatalogStyles() {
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
      @keyframes gu-reveal {
        from { opacity: 0; transform: translate3d(0, 16px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-drift { animation: gu-drift 20s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 24s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.8s cubic-bezier(0.22, 1, 0.36, 1) both; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 44px 44px;
        -webkit-mask-image: radial-gradient(ellipse 75% 65% at 50% 30%, #000 25%, transparent 100%);
        mask-image: radial-gradient(ellipse 75% 65% at 50% 30%, #000 25%, transparent 100%);
      }
      .gu-dots {
        background-image: radial-gradient(var(--gu-dot) 1.2px, transparent 1.5px);
        background-size: 24px 24px;
        -webkit-mask-image: radial-gradient(ellipse 70% 60% at 50% 60%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 70% 60% at 50% 60%, #000 20%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-reveal {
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

export default function PublicExamsPage() {
  const { requireLogin } = useGuestGate();

  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [level, setLevel] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  // Filter akses: "semua" | "gratis" | "premium". Bisa ditautkan
  // dari beranda/overview lewat ?akses=gratis.
  const [access, setAccess] = useState<"semua" | "gratis" | "premium">(() => {
    const param = searchParams.get("akses");
    return param === "gratis" || param === "premium" ? param : "semua";
  });
  const changeAccess = (next: "semua" | "gratis" | "premium") => {
    setAccess(next);
    const params = new URLSearchParams(searchParams);
    if (next === "semua") params.delete("akses");
    else params.set("akses", next);
    setSearchParams(params, { replace: true });
  };

  // Filter jenjang/kesulitan/akses di server. Limit 24 agar paket
  // gratis (diurutkan di depan) dan Premium sama-sama terlihat.
  const { data, loading, error, reload } = useAsync(
    () => listExams({ level, difficulty, access, limit: 24 }),
    [level, difficulty, access]
  );
  const [searchResult, setSearchResult] = useState<{
    exams: ExamPackage[];
    total: number;
  } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);

  const searching = q.trim().length >= 2;

  useEffect(() => {
    if (!searching) {
      setSearchResult(null);
      setSearchError(false);
      return;
    }
    setSearchLoading(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      searchCatalog({
        query: q.trim(),
        kind: "exams",
        level,
        difficulty,
        limit: 20,
      })
        .then((result) => {
          if (cancelled) return;
          setSearchResult({
            exams: result.exams.map(searchExamToExamPackage),
            total: result.exam_total,
          });
          setSearchError(false);
        })
        .catch(() => {
          if (!cancelled) setSearchError(true);
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, level, difficulty, searching, searchNonce]);

  const filtered = useMemo(
    () =>
      (searching
        ? (searchResult?.exams ?? [])
        : (data ?? [])
            .filter((e) => e.status === "Published")
            .filter((e) => level === "all" || e.level === level)
            .filter(
              (e) => difficulty === "all" || e.difficulty === difficulty
            )
      )
        .filter((e) =>
          access === "gratis"
            ? !e.premium
            : access === "premium"
              ? e.premium
              : true
        )
        // Gratis dulu (stabil) agar jalur gratis tidak terkubur.
        .sort((a, b) => Number(a.premium) - Number(b.premium)),
    [data, level, difficulty, access, searching, searchResult]
  );

  return (
    <>
      <CatalogStyles />

      <section className="relative isolate bg-gradient-to-b from-[#c3e8e0] via-[#e2f3f0] to-[#cfeae3] dark:from-[#0a2420] dark:via-[#0c2220] dark:to-[#0b1f19]">
        <DecorLayer>
          <div className={`gu-grid absolute inset-0 ${patternLine}`} />
          <div className={`gu-dots absolute inset-x-0 bottom-0 h-2/3 ${patternDot}`} />

          <div className="gu-drift-rev absolute -left-32 -top-24 h-[28rem] w-[28rem] rounded-full bg-teal-400/55 blur-[100px] dark:bg-teal-500/25" />

          <div className="gu-drift absolute -right-32 top-1/3 h-[26rem] w-[26rem] rounded-full bg-emerald-400/50 blur-[100px] dark:bg-emerald-500/25" />

          <div className="absolute -bottom-32 left-1/4 h-96 w-96 rounded-full bg-teal-300/55 blur-3xl dark:bg-teal-700/20" />

          <div className="absolute right-[6%] top-16 h-44 w-44 rotate-45 rounded-[2.5rem] border border-teal-400/45 dark:border-teal-400/10" />

          <div className="absolute left-[4%] top-56 h-28 w-28 rotate-12 rounded-3xl border border-emerald-400/45 bg-gradient-to-br from-white/70 to-teal-200/30 dark:border-emerald-400/20 dark:from-white/5" />

          <div className="absolute -right-20 bottom-24 h-64 w-64 rounded-full border border-emerald-400/45 dark:border-emerald-500/10" />

          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-400/50 to-transparent dark:via-teal-500/30" />
        </DecorLayer>

        <div className="container relative z-10 py-14 sm:py-20">
          <SectionHeading
            eyebrow="Paket Ujian"
            title="Katalog paket ujian"
            description="Lihat jenjang, durasi, dan jumlah soal. Masuk untuk mengerjakan."
          />

          <div className="mt-10 flex flex-col gap-3 rounded-2xl border border-teal-200/70 bg-card/70 p-3 shadow-[0_16px_44px_-26px_rgba(15,118,110,0.4)] backdrop-blur-md dark:border-teal-900/40 sm:flex-row">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder="Cari paket ujian..."
              className="flex-1"
            />

            <FilterSelect
              value={level}
              onChange={setLevel}
              options={[...LEVELS]}
              allLabel="Semua jenjang"
            />

            <FilterSelect
              value={difficulty}
              onChange={setDifficulty}
              options={[...DIFFICULTIES]}
              allLabel="Semua tingkat"
            />

            <FilterSelect
              value={access === "gratis" ? "Gratis Saja" : access === "premium" ? "Premium" : "all"}
              onChange={(value) =>
                changeAccess(value === "Gratis Saja" ? "gratis" : value === "Premium" ? "premium" : "semua")
              }
              options={["Gratis Saja", "Premium"]}
              allLabel="Semua Akses"
            />
          </div>

          <div className="mt-8">
            {searching && searchLoading && !searchResult ? (
              <CardGridSkeleton count={3} />
            ) : searching && searchError ? (
              <ErrorState
                message="Pencarian gagal dimuat. Periksa koneksimu lalu coba lagi."
                onRetry={() => setSearchNonce((n) => n + 1)}
              />
            ) : !searching && loading ? (
              <CardGridSkeleton count={3} />
            ) : !searching && error ? (
              <ErrorState message={error} onRetry={reload} />
            ) : filtered.length === 0 ? (
              <EmptyState
                title={
                  searching
                    ? `Tidak ditemukan untuk "${q.trim()}". Coba kata lain.`
                    : access === "gratis"
                      ? "Belum ada paket gratis untuk filter ini. Paket gratis saat ini adalah jatah Persiapan TKA: 1 latihan + tryout ANCHOR per mapel."
                      : "Paket ujian tidak ditemukan"
                }
              />
            ) : (
              <>
                <p className="mb-4 text-sm font-medium text-muted-foreground">
                  {searching && searchResult
                    ? searchResult.total > filtered.length
                      ? `Menampilkan ${filtered.length} dari ${searchResult.total} paket ujian. Persempit kata kunci atau filter untuk hasil lain.`
                      : `${searchResult.total} paket ujian ditemukan`
                    : `${filtered.length} paket ujian ditampilkan${access === "gratis" ? " (gratis saja)" : access === "premium" ? " (Premium)" : ", gratis di depan"}`}
                </p>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((e) => (
                  <ExamCard
                    key={e.id}
                    exam={e}
                    actionLabel="Mulai"
                    onAction={() =>
                      requireLogin(`mengerjakan paket "${e.title}"`, `/dashboard/exams/${e.id}`)
                    }
                  />
                ))}
              </div>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
