import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, ClipboardList, Loader2, Lock, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  searchCatalog,
  type CatalogSearchResult,
} from "@/services/catalog.service";

/**
 * Pencarian global materi + paket ujian.
 * Hasil dari RPC server (metadata katalog saja, maks 20 per jenis),
 * debounce 300ms, kata kunci minimum 2 huruf.
 * variant "student": klik langsung ke halaman detail dashboard.
 * Hasil dibatasi kelas siswa sendiri (paket kelas persis, materi fase
 * kelasnya) agar tidak mengantar ke paket kelas lain yang tidak bisa
 * dibuka; profil tanpa jenjang/kelas tetap melihat semua berlabel kelas.
 * variant "public": klik ke katalog publik dengan kata kunci terisi,
 * lalu gerbang login yang sudah ada menangani langkah berikutnya.
 */
export function GlobalSearch({
  variant,
  className,
  autoFocus = false,
}: {
  variant: "public" | "student";
  className?: string;
  autoFocus?: boolean;
}) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [result, setResult] = useState<CatalogSearchResult | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  // Lingkup kelas siswa; null = semua kelas. scopeReady false selama
  // profil siswa belum selesai dibaca (pencarian menunggu, bukan
  // menampilkan hasil semua kelas lalu berubah).
  const [scope, setScope] = useState<{ level: string; grade: number } | null>(
    null
  );
  const [scopeReady, setScopeReady] = useState(variant === "public");

  const query = q.trim();

  useEffect(() => {
    if (variant !== "student") return;
    let cancelled = false;
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) return;
        const { data: profile } = await supabase
          .from("profiles")
          .select("education_level, grade")
          .eq("id", session.user.id)
          .maybeSingle();
        const level =
          typeof profile?.education_level === "string"
            ? profile.education_level
            : "";
        const grade =
          profile?.grade != null && Number.isFinite(Number(profile.grade))
            ? Number(profile.grade)
            : null;
        if (
          !cancelled &&
          ["SD", "SMP", "SMA", "SMK"].includes(level) &&
          grade != null &&
          grade >= 1 &&
          grade <= 12
        ) {
          setScope({ level, grade });
        }
      } catch {
        // Profil gagal dibaca: tetap semua kelas berlabel, seperti semula.
      } finally {
        if (!cancelled) setScopeReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [variant]);

  useEffect(() => {
    if (query.length < 2) {
      setResult(null);
      setLoading(false);
      setError(false);
      return;
    }
    if (!scopeReady) {
      setLoading(true);
      return;
    }
    setLoading(true);
    const requestId = ++requestRef.current;
    const timer = setTimeout(() => {
      searchCatalog({
        query,
        kind: "all",
        limit: 8,
        studentLevel: scope?.level ?? null,
        studentGrade: scope?.grade ?? null,
      })
        .then((data) => {
          if (requestRef.current !== requestId) return;
          setResult(data);
          setError(false);
        })
        .catch(() => {
          if (requestRef.current !== requestId) return;
          setResult(null);
          setError(true);
        })
        .finally(() => {
          if (requestRef.current === requestId) setLoading(false);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, scope, scopeReady]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function go(path: string) {
    setOpen(false);
    setQ("");
    navigate(path);
  }

  const showPanel = open && query.length >= 2;
  const empty =
    result !== null && result.courses.length === 0 && result.exams.length === 0;
  const otherTotal = result
    ? result.course_total_other + result.exam_total_other
    : 0;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter" && query.length >= 2) {
            go(
              variant === "student"
                ? `/dashboard/courses?q=${encodeURIComponent(query)}`
                : `/courses?q=${encodeURIComponent(query)}`
            );
          }
        }}
        placeholder="Cari materi atau paket ujian..."
        aria-label="Cari materi atau paket ujian"
        className="h-10 rounded-xl border-emerald-200/80 bg-white/80 pl-10 pr-9 shadow-sm shadow-emerald-900/5 focus-visible:ring-emerald-500/40 dark:border-emerald-900/50 dark:bg-slate-900/60"
      />
      {q && (
        <button
          type="button"
          onClick={() => setQ("")}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Hapus pencarian"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      {showPanel && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-[60] max-h-[min(480px,75vh)] overflow-y-auto rounded-2xl border border-emerald-200/80 bg-white p-2 shadow-xl shadow-emerald-900/15 dark:border-emerald-900/50 dark:bg-slate-950 sm:min-w-[380px]">
          {loading && !result ? (
            <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Mencari "{query}"...
            </div>
          ) : error ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              Pencarian gagal dimuat. Periksa koneksimu lalu coba lagi.
            </p>
          ) : empty ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              {scope && otherTotal > 0 ? (
                <>
                  Tidak ada hasil "{query}" untuk Kelas {scope.grade}{" "}
                  {scope.level}. Ada {otherTotal} hasil di kelas lain, tetapi
                  tidak ditampilkan di sini karena paket ujian hanya bisa
                  dibuka untuk kelasmu. Coba kata lain, misalnya "pecahan"
                  atau "pantun".
                </>
              ) : (
                <>
                  Tidak ditemukan untuk "{query}". Coba kata lain, misalnya
                  "pecahan" atau "pantun".
                </>
              )}
            </p>
          ) : result ? (
            <>
              {scope && (
                <p className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted-foreground">
                  Hasil untuk Kelas {scope.grade} {scope.level}
                </p>
              )}
              {result.courses.length > 0 && (
                <div>
                  <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    Materi ({result.course_total})
                  </p>
                  {result.courses.map((course) => (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() =>
                        go(
                          variant === "student"
                            ? `/dashboard/courses/${course.id}`
                            : `/courses?q=${encodeURIComponent(course.title)}`
                        )
                      }
                      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        <BookOpen className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {course.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {course.category} · {course.level}
                          {course.grade ? ` · Kelas ${course.grade}` : ""}
                          {course.lesson_count > 0
                            ? ` · ${course.lesson_count} pelajaran`
                            : ""}
                        </span>
                      </span>
                      {course.premium ? (
                        <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                          <Lock className="h-3 w-3" /> Premium
                        </span>
                      ) : (
                        <span className="mt-1 shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          Gratis
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {result.exams.length > 0 && (
                <div>
                  <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                    Paket Ujian ({result.exam_total})
                  </p>
                  {result.exams.map((exam) => (
                    <button
                      key={exam.id}
                      type="button"
                      onClick={() =>
                        go(
                          variant === "student"
                            ? `/dashboard/exams/${exam.id}`
                            : `/exams?q=${encodeURIComponent(exam.title)}`
                        )
                      }
                      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-teal-50 dark:hover:bg-teal-950/50"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                        <ClipboardList className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {exam.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {exam.subject ?? exam.category} · {exam.level}
                          {exam.grade ? ` · Kelas ${exam.grade}` : ""} ·{" "}
                          {exam.question_count} soal
                        </span>
                      </span>
                      {exam.premium ? (
                        <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                          <Lock className="h-3 w-3" /> Premium
                        </span>
                      ) : (
                        <span className="mt-1 shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          Gratis
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {(result.course_total > result.courses.length ||
                result.exam_total > result.exams.length) && (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  Menampilkan sebagian hasil. Persempit kata kunci atau buka
                  katalog untuk melihat semuanya.
                </p>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
