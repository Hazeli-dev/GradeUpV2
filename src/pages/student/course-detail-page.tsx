
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  Layers3,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  BookMarked,
  Users,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";

import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from "@/components/shared/states";

import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import {
  courseThumbnailSrcSet,
  courseThumbnailWebp,
  fallbackToOriginalThumbnail,
} from "@/lib/course-thumbnail";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/utils/format";
import { pesanErrorSiswa } from "@/lib/pesan-error";

/* =========================================
   TYPES
========================================= */

interface CourseLesson {
  id: string;
  title: string;
  description: string | null;
  estimated_minutes: number;
  sort_order: number;
  is_published: boolean;
}

interface CourseModule {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_published: boolean;
  course_lessons: CourseLesson[] | null;
}

interface CourseDetail {
  id: string;
  title: string;
  description: string | null;
  category: string;
  level: string | null;
  instructor: string;
  premium: boolean;
  status: string;
  thumbnail: string | null;
  course_modules: CourseModule[] | null;
}

interface StudentProfile {
  plan: string | null;
  is_premium: boolean | null;
  premium_until: string | null;
}

interface CourseData {
  course: CourseDetail;
  isPremiumUser: boolean;
}

/* =========================================
   HELPERS
========================================= */

function getPublishedModules(
  modules: CourseModule[] | null
): CourseModule[] {
  return (modules ?? [])
    .filter((module) => module.is_published)
    .map((module) => ({
      ...module,
      course_lessons: (module.course_lessons ?? [])
        .filter((lesson) => lesson.is_published)
        .sort((a, b) => a.sort_order - b.sort_order),
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

function getTotalLessons(modules: CourseModule[]): number {
  return modules.reduce(
    (total, module) =>
      total + (module.course_lessons?.length ?? 0),
    0
  );
}

function getTotalDuration(modules: CourseModule[]): number {
  return modules.reduce(
    (total, module) =>
      total +
      (module.course_lessons ?? []).reduce(
        (lessonTotal, lesson) =>
          lessonTotal + (lesson.estimated_minutes || 0),
        0
      ),
    0
  );
}

/* =========================================
   COURSE DETAIL PAGE
========================================= */

export default function CourseDetailPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { openUpgrade } = useUpgradeModal();

  const [data, setData] = useState<CourseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedModules, setExpandedModules] = useState<
    Record<string, boolean>
  >({});

  const [startingLessonId, setStartingLessonId] =
    useState<string | null>(null);

  /* =========================================
     FETCH COURSE
  ========================================= */


const fetchCourse = useCallback(async () => {
  if (!courseId) {
    setError("ID kursus tidak ditemukan.");
    setLoading(false);
    return;
  }

  setLoading(true);
  setError(null);

  try {
    // 1. Ambil session login dari cache Supabase
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    const user = session?.user ?? null;

    // 2. Ambil data kursus dan profil secara bersamaan
    const coursePromise = supabase
      .from("courses")
      .select(`
        id,
        title,
        description,
        category,
        level,
        instructor,
        premium,
        status,
        thumbnail
      `)
      .eq("id", courseId)
      .eq("status", "Published")
      .maybeSingle();

    const profilePromise = user
      ? supabase
          .from("profiles")
          .select("plan, is_premium, premium_until")
          .eq("id", user.id)
          .maybeSingle()
      : Promise.resolve({
          data: null,
          error: null,
        });

    const [courseResult, profileResult] =
      await Promise.all([
        coursePromise,
        profilePromise,
      ]);

    if (courseResult.error) {
      throw courseResult.error;
    }

    if (profileResult.error) {
      throw profileResult.error;
    }

    if (!courseResult.data) {
      setData(null);
      return;
    }

    // 3. Periksa akses Premium
    const studentProfile =
      profileResult.data as StudentProfile | null;

    const premiumUntil = studentProfile?.premium_until
      ? new Date(studentProfile.premium_until).getTime()
      : 0;

    const isPremiumUser =
      studentProfile?.plan === "Premium" &&
      studentProfile?.is_premium === true &&
      Number.isFinite(premiumUntil) &&
      premiumUntil > Date.now();

    // 4. Ambil seluruh modul yang diterbitkan
    const { data: moduleRows, error: moduleError } =
      await supabase
        .from("course_modules")
        .select(`
          id,
          title,
          description,
          sort_order,
          is_published
        `)
        .eq("course_id", courseId)
        .eq("is_published", true)
        .order("sort_order", { ascending: true });

    if (moduleError) throw moduleError;

    const publishedModules =
      (moduleRows ?? []) as unknown as Omit<
        CourseModule,
        "course_lessons"
      >[];

    // 5. Ambil sesi seluruh modul sekaligus
    const moduleIds = publishedModules.map(
      (module) => module.id
    );

    let lessonRows: (CourseLesson & {
      module_id: string;
    })[] = [];

    if (moduleIds.length > 0) {
      const { data: lessons, error: lessonError } =
        await supabase
          .from("course_lessons")
          .select(`
            id,
            module_id,
            title,
            description,
            estimated_minutes,
            sort_order,
            is_published
          `)
          .in("module_id", moduleIds)
          .eq("is_published", true)
          .order("sort_order", { ascending: true });

      if (lessonError) throw lessonError;

      lessonRows = (lessons ?? []) as unknown as (
        CourseLesson & { module_id: string }
      )[];
    }

    // 6. Kelompokkan sesi menggunakan Map
    // Lebih efisien daripada filter seluruh sesi
    // berulang kali untuk setiap modul.
    const lessonsByModule = new Map<
      string,
      CourseLesson[]
    >();

    for (const module of publishedModules) {
      lessonsByModule.set(module.id, []);
    }

    for (const lesson of lessonRows) {
      const moduleLessons = lessonsByModule.get(
        lesson.module_id
      );

      if (moduleLessons) {
        const { module_id, ...lessonData } = lesson;
        moduleLessons.push(lessonData);
      }
    }

    // 7. Gabungkan data modul dan sesi
    const modulesWithLessons: CourseModule[] =
      publishedModules.map((module) => ({
        ...module,
        course_lessons:
          lessonsByModule.get(module.id) ?? [],
      }));

    // 8. Simpan hasil
    const course: CourseDetail = {
      ...courseResult.data,
      course_modules: modulesWithLessons,
    } as CourseDetail;

    setData({
      course,
      isPremiumUser,
    });

    // 9. Buka modul pertama secara otomatis
    setExpandedModules(
      Object.fromEntries(
        modulesWithLessons.map((module, index) => [
          module.id,
          index === 0,
        ])
      )
    );
  } catch (err: unknown) {
    console.error(
      "Fetch course detail error:",
      err
    );

    setError(
      pesanErrorSiswa(err, "Gagal memuat detail kursus.")
    );
  } finally {
    setLoading(false);
  }
}, [courseId]);

  
useEffect(() => {
  void fetchCourse();
}, [fetchCourse]);

  
  /* =========================================
     DERIVED DATA
  ========================================= */

  const course = data?.course ?? null;

  const modules = useMemo(
    () => getPublishedModules(course?.course_modules ?? []),
    [course]
  );

  const totalLessons = useMemo(
    () => getTotalLessons(modules),
    [modules]
  );

  const totalDuration = useMemo(
    () => getTotalDuration(modules),
    [modules]
  );

  const isLocked = Boolean(
    course?.premium && !data?.isPremiumUser
  );

  /* =========================================
     MODULE TOGGLE
  ========================================= */

  const toggleModule = (moduleId: string) => {
    setExpandedModules((previous) => ({
      ...previous,
      [moduleId]: !previous[moduleId],
    }));
  };

  /* =========================================
     START LEARNING
  ========================================= */

  const handleStartLesson = async (lesson: CourseLesson) => {
    if (!course) return;

    if (isLocked) {
      openUpgrade();
      return;
    }

    if (startingLessonId) return;

    try {
      setStartingLessonId(lesson.id);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        toast.error(
          "Silakan login terlebih dahulu untuk mulai belajar."
        );
        return;
      }

      navigate(
        `/dashboard/courses/${course.id}/learn/${lesson.id}`
      );
    } catch (err: unknown) {
      console.error("Start lesson error:", err);

      toast.error(
        pesanErrorSiswa(err, "Tidak dapat membuka sesi pembelajaran.")
      );
    } finally {
      setStartingLessonId(null);
    }
  };

  /* =========================================
     LOADING
  ========================================= */

  if (loading) {
    return <PageSkeleton />;
  }

  /* =========================================
     ERROR
  ========================================= */

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => void fetchCourse()}
      />
    );
  }

  /* =========================================
     NOT FOUND
  ========================================= */

  if (!course) {
    return (
      <EmptyState
        title="Kursus ini belum bisa dibuka"
        description="Kursus ini belum tersedia untuk akunmu atau alamatnya sudah berubah. Kembali ke daftar materi untuk memilih kursus lain."
        action={
          <Button
            onClick={() => navigate("/dashboard/courses")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke materi
          </Button>
        }
      />
    );
  }

  /* =========================================
     MAIN CONTENT
  ========================================= */

  return (
    <div className="min-h-full w-full space-y-6 pb-12 text-foreground">
      {/* BACK NAVIGATION */}

      <div className="flex items-center justify-between gap-3">
        <Link
          to="/dashboard/courses"
          className="group inline-flex items-center gap-2 rounded-xl border border-emerald-100 bg-white px-3.5 py-2.5 text-sm font-medium text-muted-foreground shadow-sm transition-all hover:border-emerald-300/80 hover:text-primary dark:border-slate-700/70 dark:bg-slate-900"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Kembali ke Materi
        </Link>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => void fetchCourse()}
          className="gap-2 text-muted-foreground"
        >
          <RefreshCw className="h-4 w-4" />
          <span className="hidden sm:inline">Muat ulang</span>
        </Button>
      </div>

      {/* COURSE HERO */}

      <section className="card-premium">
        <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
          {/* THUMBNAIL */}

          <div className="group relative aspect-[16/10] overflow-hidden bg-brand-deep dark:bg-brand-deep-dark sm:aspect-[16/8] lg:aspect-auto lg:min-h-[420px]">
            {course.thumbnail ? (
              <img
                // Detail memakai turunan WebP 1024 (srcset agar layar
                // kecil cukup mengambil 640); JPG asli tetap sumbernya
                // dan menjadi fallback onError.
                src={
                  courseThumbnailWebp(course.thumbnail, 1024) ??
                  course.thumbnail
                }
                srcSet={courseThumbnailSrcSet(course.thumbnail)}
                sizes="(max-width: 1024px) 100vw, 640px"
                alt={course.title}
                decoding="async"
                className="absolute inset-0 h-full w-full object-contain transition-transform duration-700 group-hover:scale-105"
                onError={(event) => {
                  fallbackToOriginalThumbnail(event, course.thumbnail);
                }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <GraduationCap className="h-28 w-28 text-white/70" />
              </div>
            )}

            <div className="absolute inset-0 hidden bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/10 lg:block" />

            <div className="absolute left-5 top-5 hidden flex-wrap gap-2 sm:left-7 sm:top-7 lg:flex">
              <Badge className="border border-white/20 bg-white/95 text-teal-800 shadow-sm hover:bg-white">
                {course.category || "Pembelajaran"}
              </Badge>

              <Badge className="border border-white/20 bg-slate-950/35 text-white backdrop-blur-md hover:bg-slate-950/45">
                {course.level || "Semua Jenjang"}
              </Badge>
            </div>

            {course.premium && (
              <Badge className="absolute right-5 top-5 hidden gap-1 border-0 bg-amber-400 text-amber-950 shadow-lg hover:bg-amber-400 sm:right-7 sm:top-7 lg:inline-flex">
                <Sparkles className="h-3 w-3" />
                Premium
              </Badge>
            )}

            <div className="absolute bottom-0 left-0 right-0 hidden p-5 sm:p-7 lg:block lg:p-8">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-200">
                <BookMarked className="h-4 w-4" />
                GradeUp Learning
              </div>

              <h1 className="max-w-2xl text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm sm:text-3xl lg:text-4xl">
                {course.title}
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-6 text-white/80">
                Mulai perjalanan belajarmu, pahami setiap materi,
                dan tingkatkan kemampuan melalui pembelajaran
                interaktif.
              </p>
            </div>
          </div>

          {/* COURSE INFORMATION */}

          <div className="flex flex-col justify-between gap-6 p-4 sm:p-7 lg:p-8">
            <div className="space-y-5 sm:space-y-6">
              <div className="lg:hidden">
                <div className="mb-3 flex flex-wrap gap-2">
                  <Badge className="border border-emerald-100 bg-emerald-50 text-teal-800 hover:bg-emerald-50">
                    {course.category || "Pembelajaran"}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-emerald-200 text-emerald-700"
                  >
                    {course.level || "Semua Jenjang"}
                  </Badge>
                  {course.premium && (
                    <Badge className="gap-1 border-0 bg-amber-400 text-amber-950 hover:bg-amber-400">
                      <Sparkles className="h-3 w-3" />
                      Premium
                    </Badge>
                  )}
                </div>
                <h1 className="text-[22px] font-extrabold leading-snug tracking-tight sm:text-3xl">
                  {course.title}
                </h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Mulai perjalanan belajarmu, pahami setiap materi, dan
                  tingkatkan kemampuan melalui pembelajaran interaktif.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {course.premium ? (
                  <Badge
                    variant="outline"
                    className="gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  >
                    <Lock className="h-3 w-3" />
                    Kursus Premium
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Kursus Gratis
                  </Badge>
                )}

                {data?.isPremiumUser && course.premium && (
                  <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                    <ShieldCheck className="h-3 w-3" />
                    Akses Aktif
                  </Badge>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
                  Tentang Kursus
                </p>

                <p className="text-sm leading-7 text-muted-foreground">
                  {course.description ||
                    "Belum ada deskripsi untuk kursus ini."}
                </p>
              </div>

              {/* STATISTICS */}

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 transition-colors hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Layers3 className="h-4 w-4" />
                  </div>
                  <p className="text-2xl font-extrabold tracking-tight">
                    {modules.length}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Modul pembelajaran
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 transition-colors hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <p className="text-2xl font-extrabold tracking-tight">
                    {totalLessons}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Sesi pembelajaran
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 transition-colors hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Clock className="h-4 w-4" />
                  </div>
                  <p className="text-lg font-extrabold tracking-tight">
                    {formatDuration(totalDuration)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Estimasi belajar
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 transition-colors hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <GraduationCap className="h-4 w-4" />
                  </div>
                  <p className="truncate text-base font-extrabold tracking-tight">
                    {course.instructor || "GradeUp"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pengajar
                  </p>
                </div>
              </div>
            </div>

            {/* ACCESS PANEL */}

            <div
              className={cn(
                "rounded-2xl border p-4 sm:p-5",
                isLocked
                  ? "border-amber-500/25 bg-amber-500/5"
                  : "border-emerald-500/25 bg-emerald-500/5"
              )}
            >
              {isLocked ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Lock className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="font-bold">
                        Buka Akses Premium
                      </p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        Nikmati akses ke seluruh materi kursus
                        Premium GradeUp dengan berlangganan.
                      </p>
                    </div>
                  </div>

                  <Button
                    className="w-full gap-2 bg-amber-500 text-amber-950 hover:bg-amber-400"
                    onClick={openUpgrade}
                  >
                    <Sparkles className="h-4 w-4" />
                    Lihat Akses Premium
                    <ArrowUpRight className="ml-auto h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() =>
                      navigate("/dashboard/courses?akses=gratis")
                    }
                  >
                    Lihat materi gratis
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>

                  <div>
                    <p className="font-bold">
                      Kamu siap untuk belajar!
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      Pilih salah satu sesi di bawah untuk
                      memulai pembelajaran.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* LEARNING STRUCTURE */}

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_310px]">
        {/* MODULE LIST */}

        <section className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
                <BookOpen className="h-4 w-4" />
                Jalur Belajar
              </div>

              <h2 className="text-2xl font-extrabold tracking-tight">
                Struktur Pembelajaran
              </h2>

              <p className="mt-1 text-sm text-muted-foreground">
                Ikuti modul dan sesi secara bertahap untuk
                memahami seluruh materi.
              </p>
            </div>

            <Badge
              variant="outline"
              className="rounded-full px-3 py-1"
            >
              {totalLessons} Sesi
            </Badge>
          </div>

          {modules.length === 0 ? (
            isLocked ? (
              <EmptyState
                title="Kursus ini khusus Premium"
                description="Daftar modul dan sesi kursus ini hanya bisa dibuka siswa dengan Premium aktif. Aktifkan Premium untuk membuka seluruh materinya, atau mulai dari kursus gratis yang tersedia."
                action={
                  <Button onClick={openUpgrade} className="gap-2">
                    Aktifkan Premium
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="Materi sedang disiapkan"
                description="Modul dan sesi kursus ini sedang disiapkan. Sambil menunggu, kamu bisa membuka kursus lain yang sudah tersedia."
              />
            )
          ) : (
            <div className="space-y-4">
              {modules.map((module, moduleIndex) => {
                const lessons = module.course_lessons ?? [];
                const isExpanded =
                  expandedModules[module.id] ?? false;

                return (
                  <Card
                    key={module.id}
                    className="card-premium transition-all hover:border-emerald-300/80"
                  >
                    <button
                      type="button"
                      onClick={() => toggleModule(module.id)}
                      className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 sm:p-5"
                      aria-expanded={isExpanded}
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-lg font-extrabold text-white shadow-md shadow-emerald-600/20">
                        {String(moduleIndex + 1).padStart(2, "0")}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-primary">
                            Modul {moduleIndex + 1}
                          </span>

                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />

                          <span className="text-xs text-muted-foreground">
                            {lessons.length} sesi
                          </span>
                        </div>

                        <p className="font-bold leading-snug text-foreground">
                          {module.title}
                        </p>

                        {module.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {module.description}
                          </p>
                        )}
                      </div>

                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50/70 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        {isExpanded ? (
                          <ChevronDown className="h-5 w-5" />
                        ) : (
                          <ChevronRight className="h-5 w-5" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <CardContent className="space-y-2 border-t border-emerald-100 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30 sm:p-4">
                        {lessons.length === 0 ? (
                          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-6 text-center dark:border-emerald-900/50 dark:bg-emerald-950/30">
                            <BookOpen className="mx-auto h-7 w-7 text-muted-foreground/50" />
                            <p className="mt-2 text-sm text-muted-foreground">
                              Belum ada sesi yang diterbitkan.
                            </p>
                          </div>
                        ) : (
                          lessons.map((lesson, lessonIndex) => {
                            const isStarting =
                              startingLessonId === lesson.id;

                            return (
                              <div
                                key={lesson.id}
                                className={cn(
                                  "group flex flex-col gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 transition-all dark:border-emerald-900/50 dark:bg-emerald-950/40",
                                  "hover:border-emerald-300 hover:shadow-sm sm:flex-row sm:items-center sm:p-4"
                                )}
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                                    <BookOpen className="h-4 w-4" />
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold leading-snug text-foreground">
                                      {lesson.title}
                                    </p>

                                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3 w-3" />
                                        {formatDuration(
                                          lesson.estimated_minutes || 0
                                        )}
                                      </span>

                                      <span>
                                        Sesi {lessonIndex + 1}
                                      </span>
                                    </div>

                                    {lesson.description && (
                                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                                        {lesson.description}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <Button
                                  size="sm"
                                  className="w-full shrink-0 gap-2 rounded-lg sm:w-auto"
                                  variant={
                                    isLocked ? "outline" : "default"
                                  }
                                  disabled={
                                    isLocked ||
                                    startingLessonId !== null
                                  }
                                  onClick={() =>
                                    void handleStartLesson(lesson)
                                  }
                                >
                                  {isStarting ? (
                                    <RefreshCw className="h-4 w-4 animate-spin" />
                                  ) : isLocked ? (
                                    <Lock className="h-4 w-4" />
                                  ) : (
                                    <Play className="h-4 w-4 fill-current" />
                                  )}

                                  {isLocked
                                    ? "Premium"
                                    : isStarting
                                      ? "Membuka..."
                                      : "Mulai Belajar"}
                                </Button>
                              </div>
                            );
                          })
                        )}
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* COURSE SIDEBAR */}

        <aside className="space-y-4 2xl:sticky 2xl:top-24">
          <Card className="card-premium">
            <div className="border-b border-emerald-100 bg-gradient-to-b from-emerald-50 to-white p-5 dark:border-emerald-900/50 dark:from-emerald-950/50 dark:to-slate-900">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <GraduationCap className="h-5 w-5" />
              </div>

              <h3 className="text-base font-extrabold tracking-tight">
                Ringkasan Kursus
              </h3>

              <p className="mt-1 text-xs text-muted-foreground">
                Informasi pembelajaran yang tersedia.
              </p>
            </div>

            <CardContent className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                  <Layers3 className="mb-2 h-4 w-4 text-primary" />
                  <p className="text-xl font-extrabold">
                    {modules.length}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Modul
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                  <BookOpen className="mb-2 h-4 w-4 text-primary" />
                  <p className="text-xl font-extrabold">
                    {totalLessons}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Sesi
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">
                    Ketersediaan materi
                  </span>
                  <span className="font-bold text-primary">
                    {totalLessons} sesi diterbitkan
                  </span>
                </div>

                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Jumlah sesi yang telah diterbitkan oleh pengajar.
                </p>
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-3 text-sm">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Estimasi belajar
                  </span>
                  <span className="ml-auto font-semibold">
                    {formatDuration(totalDuration)}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Pengajar
                  </span>
                  <span className="ml-auto max-w-[120px] truncate font-semibold">
                    {course.instructor || "GradeUp"}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Akses kursus
                  </span>
                  <span className="ml-auto font-semibold">
                    {course.premium ? "Premium" : "Gratis"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* LEARNING TIP */}

          <Card className="card-premium">
            <CardContent className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-600/20">
                  <Sparkles className="h-4 w-4" />
                </div>

                <h3 className="text-base font-extrabold tracking-tight">
                  Tips Belajar
                </h3>
              </div>

              <p className="text-xs leading-6 text-muted-foreground">
                Pelajari materi secara berurutan. Setelah memahami
                satu bagian, kerjakan checkpoint untuk memastikan
                pemahamanmu sebelum membuka bagian selanjutnya.
              </p>
            </CardContent>
          </Card>

          {/* PREMIUM INFORMATION */}

          {course.premium && (
            <Card className="rounded-2xl border-amber-500/25 bg-amber-500/[0.04] shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <Sparkles className="h-4 w-4" />
                  <span className="text-sm font-bold">
                    GradeUp Premium
                  </span>
                </div>

                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Kursus ini termasuk dalam koleksi Premium
                  GradeUp.
                </p>

                {!data?.isPremiumUser && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4 w-full border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-400"
                    onClick={openUpgrade}
                  >
                    Lihat Premium
                    <ArrowUpRight className="ml-2 h-4 w-4" />
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
