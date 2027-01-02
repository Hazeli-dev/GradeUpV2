import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SearchInput } from "@/components/shared/search-input";
import {
  EMPTY_OPTION_VALUE,
  FilterSelect,
  matchesFilterOption,
} from "@/components/shared/filter-select";
import { CourseCard } from "@/components/shared/course-card";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/use-async";
import { useGuestGate } from "@/hooks/use-guest-gate";
import {
  listCategories,
  listCourses,
  searchCatalog,
  searchCourseToCatalogCourse,
  type CatalogCourse,
} from "@/services/catalog.service";
import { LEVELS } from "@/constants";

export default function PublicCoursesPage() {
  const { requireLogin } = useGuestGate();
  const { data, loading, error, reload } = useAsync(listCourses);
  const { data: categories } = useAsync(listCategories);
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState("all");
  const [level, setLevel] = useState("all");
  // Filter akses: "semua" | "gratis" | "premium". Bisa ditautkan
  // dari beranda/overview lewat ?akses=gratis.
  const [access, setAccess] = useState(() => {
    const param = searchParams.get("akses");
    return param === "gratis" || param === "premium" ? param : "semua";
  });
  const changeAccess = (next: string) => {
    setAccess(next);
    const params = new URLSearchParams(searchParams);
    if (next === "semua") params.delete("akses");
    else params.set("akses", next);
    setSearchParams(params, { replace: true });
  };
  const [searchResult, setSearchResult] = useState<{
    courses: CatalogCourse[];
    total: number;
  } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);
  // HP RAM kecil: render bertahap, jangan 177 kartu sekaligus.
  const [visibleCount, setVisibleCount] = useState(24);
  useEffect(() => { setVisibleCount(24); }, [q, category, level, access]);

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
        kind: "courses",
        level,
        // Sentinel "Tanpa kategori" bukan nama kategori di database:
        // jangan kirim ke RPC, penyaringan kosongnya di klien (filtered).
        category: category === EMPTY_OPTION_VALUE ? "all" : category,
        limit: 20,
      })
        .then((result) => {
          if (cancelled) return;
          setSearchResult({
            courses: result.courses.map(searchCourseToCatalogCourse),
            total: result.course_total,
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
  }, [q, category, level, searching, searchNonce]);

  // Opsi dropdown kategori: nama dari tabel categories digabung kategori
  // kursus terbit yang benar-benar tampil, supaya tidak ada kursus yang
  // tak terjangkau filter dan kategori kosong/null tetap muncul sebagai
  // opsi berlabel "Tanpa kategori" (null di sini), bukan label kosong.
  const categoryOptions = useMemo<Array<string | null>>(() => {
    const names = new Set<string>();
    let hasEmptyCategory = false;
    const collect = (raw: string | null | undefined) => {
      const name = raw?.trim() ?? "";
      if (name === "") hasEmptyCategory = true;
      else names.add(name);
    };
    (categories ?? []).forEach((c) => collect(c.name));
    (data ?? [])
      .filter((c) => c.status === "Published")
      .forEach((c) => collect(c.category));
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "id"));
    return hasEmptyCategory ? [...sorted, null] : sorted;
  }, [categories, data]);

  const filtered = useMemo(
    () =>
      (searching
        ? // Hasil RPC disaring lagi di klien: wajib untuk opsi
          // "Tanpa kategori" (sentinel tidak dikirim ke RPC, lihat di
          // atas), dan tidak mengubah hasil untuk kategori bernama.
          (searchResult?.courses ?? []).filter((c) =>
            matchesFilterOption(category, c.category)
          )
        : (data ?? [])
            .filter((c) => c.status === "Published")
            .filter((c) => matchesFilterOption(category, c.category))
            .filter((c) => level === "all" || c.level === level)
      )
        .filter((c) =>
          access === "gratis"
            ? !c.premium
            : access === "premium"
              ? c.premium
              : true
        )
        // Gratis dulu (stabil) agar jalur gratis tidak terkubur.
        .sort((a, b) => Number(a.premium) - Number(b.premium)),
    [data, category, level, access, searching, searchResult]
  );

  return (
    <section className="bg-[#f6f8f7] dark:bg-[#0b1512]">
      <div className="container py-10 sm:py-14">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">
            Katalog Materi
          </p>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-4xl">
            Jelajahi materi belajar
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
            Cari materi berdasarkan kategori dan jenjang. Masuk untuk mulai belajar.
          </p>
        </div>
        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder="Cari materi..." className="flex-1" />
          <FilterSelect value={category} onChange={setCategory} options={categoryOptions} allLabel="Semua kategori" />
          <FilterSelect value={level} onChange={setLevel} options={[...LEVELS]} allLabel="Semua jenjang" />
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
            <CardGridSkeleton />
          ) : searching && searchError ? (
            <ErrorState
              message="Pencarian gagal dimuat. Periksa koneksimu lalu coba lagi."
              onRetry={() => setSearchNonce((n) => n + 1)}
            />
          ) : !searching && loading ? (
            <CardGridSkeleton />
          ) : !searching && error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : filtered.length === 0 ? (
            <EmptyState title={searching ? `Tidak ditemukan untuk "${q.trim()}". Coba kata lain.` : access === "gratis" ? "Belum ada materi gratis untuk filter ini. Ada 16 kursus gratis bertanda Gratis di katalog — coba longgarkan filter jenjang/kategori untuk melihatnya." : "Materi tidak ditemukan"} action={<Button variant="outline" onClick={() => { setQ(""); setCategory("all"); setLevel("all"); changeAccess("semua"); }}>Reset filter</Button>} />
          ) : (
            <>
              <p aria-live="polite" className="mb-4 text-sm text-slate-600 dark:text-slate-300">
                {searching && searchResult
                  ? searchResult.total > filtered.length
                    ? `Menampilkan ${filtered.length} dari ${searchResult.total} materi. Persempit kata kunci atau filter untuk hasil lain.`
                    : `${searchResult.total} materi ditemukan`
                  : `${filtered.length} materi ditemukan`}
              </p>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filtered.slice(0, visibleCount).map((c) => (
                  <CourseCard key={c.id} course={c} variant="catalog" onClick={() => requireLogin(`mempelajari materi "${c.title}"`, `/dashboard/courses/${c.id}`)} />
                ))}
              </div>
              {visibleCount < filtered.length && (
                <div className="mt-8 text-center">
                  <Button variant="outline" onClick={() => setVisibleCount((n) => n + 24)}>
                    Tampilkan lebih banyak ({filtered.length - visibleCount} lagi)
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
