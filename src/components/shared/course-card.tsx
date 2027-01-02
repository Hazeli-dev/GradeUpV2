
import {
  Clock,
  Lock,
  Play,
  Star,
  Users,
  ArrowUpRight,
  CheckCircle2,
  GraduationCap,
} from "lucide-react";

import { memo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  courseThumbnailSrcSet,
  courseThumbnailWebp,
} from "@/lib/course-thumbnail";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/utils/format";
import type { Course } from "@/types";

export interface StudentCatalogCourse {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  level?: string | null;
  instructor?: string;
  thumbnail?: string | null;
  premium: boolean;
  lessonCount?: number;
  duration?: number;
  rating?: number;
  students?: number;
  progress?: number;
}

type CourseCardData = Course | StudentCatalogCourse;

interface CourseCardProps {
  course: CourseCardData;
  showProgress?: boolean;
  onClick?: () => void;
  className?: string;
  /** "catalog": hierarki bersih satu aksen hijau untuk katalog publik;
   * default tidak berubah (dasbor/permukaan lain). */
  variant?: "default" | "catalog";
  isFavorite?: boolean;
  favoriteLoading?: boolean;
  onToggleFavorite?: () => void;
}

function isLegacyCourse(course: CourseCardData): course is Course {
  return "lessons" in course;
}

function getLessonCount(course: CourseCardData): number | undefined {
  // Utamakan lessonCount dari server (RPC hitung pelajaran). Bentuk
  // lama Course membawa lessons: [] kosong dari katalog, jadi
  // lessons.length tidak boleh menimpa angka sebenarnya.
  // Nol berarti kursus memang belum punya pelajaran terbit:
  // label disembunyikan, bukan ditampilkan "0 Pelajaran".
  const count =
    "lessonCount" in course && typeof course.lessonCount === "number"
      ? course.lessonCount
      : isLegacyCourse(course)
        ? course.lessons.length
        : course.lessonCount;

  return typeof count === "number" && count > 0 ? count : undefined;
}

export function CourseThumbnail({
  course,
  className,
  hideCategoryBadge = false,
}: {
  course: CourseCardData;
  className?: string;
  /** Katalog: kategori cukup sekali (di badan kartu), bukan badge di gambar. */
  hideCategoryBadge?: boolean;
}) {
  // Tahap gambar: 0 = turunan WebP ringan, 1 = JPG asli (fallback
  // bila turunan belum ada/gagal), 2 = placeholder. Tahap terikat
  // pada URL agar kartu yang dipakai ulang untuk kursus lain mulai
  // lagi dari turunan.
  const [fallback, setFallback] = useState<{
    forThumbnail: string;
    stage: number;
  } | null>(null);

  const thumbnail = course.thumbnail;
  const stage =
    fallback && fallback.forThumbnail === thumbnail ? fallback.stage : 0;

  const webp640 = courseThumbnailWebp(thumbnail, 640);
  const imageSrc = stage === 0 && webp640 ? webp640 : thumbnail;
  const imageSrcSet =
    stage === 0 ? courseThumbnailSrcSet(thumbnail) : undefined;

  const isImage =
    typeof thumbnail === "string" &&
    /^https?:\/\//i.test(thumbnail) &&
    stage < 2;

  return (
    <div
      className={cn(
        "relative h-36 overflow-hidden bg-brand-deep dark:bg-brand-deep-dark sm:h-40",
        className
      )}
    >
      {isImage ? (
        <img
          src={imageSrc ?? undefined}
          srcSet={imageSrcSet}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
          alt={`Ilustrasi ${course.title}`}
          loading="lazy"
          decoding="async"
          onError={() =>
            setFallback({
              forThumbnail: thumbnail as string,
              stage: webp640 && stage === 0 ? 1 : 2,
            })
          }
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
      ) : (
        <>
          <div className="absolute inset-0 bg-brand-deep dark:bg-brand-deep-dark" />

          <div className="absolute -right-10 -top-14 h-48 w-48 rounded-full border border-white/15" />
          <div className="absolute -right-2 -top-8 h-36 w-36 rounded-full border border-white/15" />
          <div className="absolute -bottom-20 left-1/4 h-44 w-44 rounded-full bg-white/10 blur-2xl" />

          <div className="absolute inset-0 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.22)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />

          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 pb-8 pt-2 text-center">
            <GraduationCap className="h-10 w-10 shrink-0 text-white/35 sm:h-14 sm:w-14" />
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/70">
              {course.category?.trim() || "Materi Pembelajaran"}
            </p>
          </div>
        </>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/10" />

      {!hideCategoryBadge && (
        <div className="absolute bottom-4 left-4 right-4 z-10">
          <Badge className="max-w-full whitespace-normal break-words rounded-2xl border border-emerald-900/20 bg-white px-3 py-1 text-left text-[10px] font-bold leading-snug text-emerald-900 shadow-sm hover:bg-white dark:bg-white dark:text-emerald-900 dark:hover:bg-white">
            {course.category?.trim() || "Materi Pembelajaran"}
          </Badge>
        </div>
      )}
    </div>
  );
}

export const CourseCard = memo(function CourseCard({
  course,
  variant = "default",
  showProgress = false,
  onClick,
  className,
  isFavorite = false,
  favoriteLoading = false,
  onToggleFavorite,
}: CourseCardProps) {
  const progress = Math.min(
    100,
    Math.max(0, Number(course.progress ?? 0))
  );

  const hasProgress =
    showProgress && typeof course.progress === "number";

  const isCompleted = hasProgress && progress >= 100;

  const lessonCount = getLessonCount(course);
  const duration = course.duration;
  const rating = course.rating;
  const students = course.students;
  const level = course.level?.trim() || "Umum";

  const catalog = variant === "catalog";
  const description =
    course.description ||
    "Pelajari materi ini untuk meningkatkan pemahaman dan kemampuan Anda.";

  return (
    <article
      className={cn(
        "group card-premium relative flex w-full flex-col",
        catalog
          ? "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          : "transition-all duration-300 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-[0_18px_36px_-24px_rgba(15,118,110,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className
      )}
    >
      {/* Tombol favorit berada di luar area navigasi kartu. */}
      {onToggleFavorite && (
        <button
          type="button"
          disabled={favoriteLoading}
          onClick={onToggleFavorite}
          aria-label={
            isFavorite
              ? `Hapus ${course.title} dari favorit`
              : `Tambahkan ${course.title} ke favorit`
          }
          aria-pressed={isFavorite}
          title={isFavorite ? "Hapus dari favorit" : "Tambahkan ke favorit"}
          className={cn(
            "absolute left-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full",
            "border border-white/30 bg-black/35 text-white shadow-lg backdrop-blur-md",
            "transition-all duration-200 hover:scale-105 hover:bg-black/55",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary",
            "disabled:cursor-not-allowed disabled:opacity-60",
            isFavorite && "border-amber-300/60 bg-amber-400 text-amber-950 hover:bg-amber-300"
          )}
        >
          <Star
            className={cn(
              "h-5 w-5 transition-transform",
              isFavorite && "scale-110 fill-current",
              favoriteLoading && "animate-pulse"
            )}
          />
        </button>
      )}

      {/* Area kartu yang membuka halaman kursus. */}
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onClick?.();
          }
        }}
        aria-label={`Buka materi ${course.title}`}
        className={cn(
          "flex w-full flex-1 cursor-pointer flex-col text-left",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        )}
      >
        <div className="relative w-full">
          <CourseThumbnail course={course} hideCategoryBadge={catalog} />

          <div className="absolute right-3 top-3 z-10">
            {course.premium ? (
              <Badge className={catalog ? "gap-1 rounded-full border border-emerald-700 bg-emerald-700 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm hover:bg-emerald-700 dark:border-emerald-600 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-600" : "gap-1 border border-amber-600/40 bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-amber-950 shadow-sm hover:bg-amber-400 dark:bg-amber-400 dark:text-amber-950 dark:hover:bg-amber-400"}>
                <Lock className="h-3 w-3" />
                Premium
              </Badge>
            ) : (
              <Badge className={catalog ? "gap-1 rounded-full border border-emerald-700 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800 shadow-sm hover:bg-white dark:border-emerald-500 dark:bg-slate-950 dark:text-emerald-300 dark:hover:bg-slate-950" : "gap-1 border border-emerald-900/20 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-800 shadow-sm hover:bg-white dark:bg-white dark:text-emerald-800 dark:hover:bg-white"}>
                <CheckCircle2 className="h-3 w-3" />
                Gratis
              </Badge>
            )}
          </div>

          {hasProgress && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/30">
              <div
                className="h-full bg-white transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            {catalog ? (
              <p className="min-w-0 truncate text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                {level}
                {course.category?.trim() ? (
                  <span className="font-semibold normal-case tracking-normal text-slate-400 dark:text-slate-500">
                    {" · "}
                    {course.category.trim()}
                  </span>
                ) : null}
              </p>
            ) : (
              <Badge
                variant="muted"
                className="max-w-full whitespace-normal break-words rounded-2xl text-left text-[10px] font-semibold leading-snug"
              >
                {level}
              </Badge>
            )}

            {hasProgress && isCompleted && (
              <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Selesai
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {/* Mobile 1 kolom: judul tampil penuh (wrap), tidak dipotong
                ellipsis. sm+ grid multi-kolom: clamp 2 baris + min-h agar
                kartu sejajar; judul utuh tetap di atribut title. */}
            <h3
              title={course.title}
              className={catalog ? "break-words text-lg font-extrabold leading-snug tracking-tight text-slate-950 transition-colors group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300 sm:line-clamp-2 sm:min-h-[3.1rem]" : "break-words text-[1.05rem] font-extrabold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary sm:line-clamp-2 sm:min-h-[2.9rem]"}
            >
              {course.title}
            </h3>

            <p className="line-clamp-2 min-h-10 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
              {description}
            </p>
          </div>

          {(lessonCount !== undefined ||
            (typeof duration === "number" && duration > 0) ||
            (typeof rating === "number" && rating > 0) ||
            (typeof students === "number" && students > 0)) && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border/70 pt-3">
              {lessonCount !== undefined && (
                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <div className={catalog ? "flex shrink-0 items-center text-emerald-700 dark:text-emerald-400" : "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"}>
                    <Play className="h-3.5 w-3.5" />
                  </div>
                  <span className="truncate">{lessonCount} Pelajaran</span>
                </div>
              )}

              {typeof duration === "number" && duration > 0 && (
                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <div className={catalog ? "flex shrink-0 items-center text-emerald-700 dark:text-emerald-400" : "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400"}>
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <span className="truncate">{formatDuration(duration)}</span>
                </div>
              )}

              {typeof rating === "number" && rating > 0 && (
                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <div className={catalog ? "flex shrink-0 items-center text-emerald-700 dark:text-emerald-400" : "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500"}>
                    <Star className={catalog ? "h-3.5 w-3.5" : "h-3.5 w-3.5 fill-current"} />
                  </div>
                  <span className="truncate font-semibold text-foreground">
                    {rating.toFixed(1)}
                  </span>
                </div>
              )}

              {typeof students === "number" && students > 0 && (
                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <div className={catalog ? "flex shrink-0 items-center text-emerald-700 dark:text-emerald-400" : "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"}>
                    <Users className="h-3.5 w-3.5" />
                  </div>
                  <span className="truncate">
                    {students.toLocaleString("id-ID")} Siswa
                  </span>
                </div>
              )}
            </div>
          )}

          {hasProgress && (
            <div className="space-y-2 border-t border-border/70 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  Progres Belajar
                </span>

                <span
                  className={cn(
                    "text-xs font-extrabold tabular-nums",
                    isCompleted
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-primary"
                  )}
                >
                  {progress}%
                </span>
              </div>

              <Progress value={progress} className="h-2" />

              <p className="text-[10px] text-muted-foreground">
                {isCompleted
                  ? "Hebat! Seluruh materi telah diselesaikan."
                  : progress > 0
                    ? "Lanjutkan belajar untuk menyelesaikan materi."
                    : "Mulai pelajari materi ini sekarang."}
              </p>
            </div>
          )}

          <div className="mt-auto flex items-center justify-between border-t border-border/70 pt-3">
            <span className={catalog ? "text-sm font-bold text-emerald-700 dark:text-emerald-400" : "text-xs font-bold text-primary"}>
              {hasProgress && progress > 0 && !isCompleted
                ? "Lanjutkan Belajar"
                : isCompleted
                  ? "Pelajari Kembali"
                  : "Mulai Belajar"}
            </span>

            <div className={catalog ? "flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition-colors duration-200 group-hover:bg-emerald-700 group-hover:text-white dark:bg-emerald-950 dark:text-emerald-300 dark:group-hover:bg-emerald-600" : "flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary transition-all duration-300 group-hover:translate-x-1 group-hover:bg-primary group-hover:text-primary-foreground"}>
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
});
