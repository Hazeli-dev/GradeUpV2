import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  Clock,
  Crown,
  GraduationCap,
  ListChecks,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/lib/supabase";

/**
 * Rekomendasi materi + paket ujian sesuai jenjang/kelas profil
 * di Overview. Data nyata dari RPC get_my_class_recommendations
 * (pemetaan fase yang sama dengan filter Materi Belajar).
 * Jenjang/kelas kosong -> tidak tampil (ajakan onboarding yang
 * menangani). RPC belum diterapkan/gagal -> tidak tampil,
 * tanpa rekomendasi karangan.
 */

interface RecommendedCourse {
  id: string;
  title: string;
  category: string;
  premium: boolean;
  lessons_total: number;
  lessons_completed: number;
}

interface RecommendedExam {
  id: string;
  title: string;
  category: string;
  subject: string | null;
  premium: boolean;
  total_questions: number | null;
  duration_minutes: number | null;
  attempted: boolean;
}

interface Recommendations {
  education_level: string | null;
  grade: number | null;
  courses: RecommendedCourse[];
  exams: RecommendedExam[];
}

const headingText = "text-slate-950 dark:text-white";

const listItem =
  "rounded-2xl border border-emerald-100 bg-emerald-50/50 transition-colors duration-300 hover:border-emerald-300/80 hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:hover:border-emerald-700/70 dark:hover:bg-emerald-950/50";

function PremiumBadge({ premium }: { premium: boolean }) {
  return premium ? (
    <Badge className="gap-1 border border-amber-300/60 bg-amber-100 font-bold text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/60 dark:text-amber-200">
      <Crown className="h-3 w-3" />
      Premium
    </Badge>
  ) : (
    <Badge
      variant="outline"
      className="border-emerald-300/70 bg-emerald-50 font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      Gratis
    </Badge>
  );
}

export function ClassRecommendations() {
  const [data, setData] = useState<Recommendations | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data: result, error } = await supabase.rpc(
        "get_my_class_recommendations",
      );

      if (cancelled || error || !result) return;

      const found = result as Recommendations;
      if (!found.education_level || found.grade == null) return;

      setData({
        education_level: found.education_level,
        grade: found.grade,
        courses: Array.isArray(found.courses) ? found.courses : [],
        exams: Array.isArray(found.exams) ? found.exams : [],
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return null;

  const empty = data.courses.length === 0 && data.exams.length === 0;

  return (
    <Card className="card-premium">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-teal-400/70 to-transparent"
      />
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle
            className={`flex items-center gap-2 text-lg font-extrabold tracking-tight ${headingText}`}
          >
            <GraduationCap className="h-5 w-5 text-teal-700 dark:text-emerald-300" />
            Untuk Kelas {data.grade} {data.education_level}
          </CardTitle>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Materi dan paket ujian yang sesuai dengan kelasmu.
          </p>
        </div>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="shrink-0 rounded-xl text-xs font-semibold text-teal-700 hover:bg-emerald-50 hover:text-teal-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200"
        >
          <Link to="/dashboard/courses">
            Lihat Semua
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {empty ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Belum ada rekomendasi khusus untuk Kelas {data.grade}{" "}
              {data.education_level} saat ini. Jelajahi materi lain
              yang tersedia sambil menunggu.
            </p>
            <Button
              asChild
              size="sm"
              className="rounded-xl bg-teal-700 font-bold text-white shadow-md shadow-teal-700/20 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <Link to="/dashboard/courses">Jelajahi Materi</Link>
            </Button>
          </div>
        ) : (
          <>
            {data.courses.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
                  <BookOpen className="h-4 w-4" />
                  Materi untukmu
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.courses.map((course) => {
                    const percent =
                      course.lessons_total > 0
                        ? Math.round(
                            (course.lessons_completed /
                              course.lessons_total) *
                              100,
                          )
                        : 0;

                    return (
                      <Link
                        key={course.id}
                        to={`/dashboard/courses/${course.id}`}
                        className={`block p-4 ${listItem}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-sm font-extrabold leading-5 ${headingText}`}
                          >
                            {course.title}
                          </p>
                          <PremiumBadge premium={course.premium} />
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {course.category} · {course.lessons_total}{" "}
                          pelajaran
                        </p>
                        {course.lessons_completed > 0 && (
                          <div className="mt-3">
                            <Progress value={percent} className="h-2" />
                            <p className="mt-1 text-[11px] font-semibold text-teal-700 dark:text-emerald-300">
                              {course.lessons_completed}/
                              {course.lessons_total} pelajaran selesai
                            </p>
                          </div>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {data.exams.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
                  <ListChecks className="h-4 w-4" />
                  Paket ujian kelasmu
                </p>
                <div className="space-y-3">
                  {data.exams.map((exam) => (
                    <Link
                      key={exam.id}
                      to={`/dashboard/exams/${exam.id}`}
                      className={`flex items-center justify-between gap-3 p-4 ${listItem}`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-extrabold ${headingText}`}
                        >
                          {exam.title}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span>{exam.subject || exam.category}</span>
                          {exam.total_questions != null && (
                            <span>{exam.total_questions} soal</span>
                          )}
                          {exam.duration_minutes != null && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {exam.duration_minutes} menit
                            </span>
                          )}
                          {exam.attempted && (
                            <span className="font-semibold text-teal-700 dark:text-emerald-300">
                              Sudah dikerjakan
                            </span>
                          )}
                        </p>
                      </div>
                      <PremiumBadge premium={exam.premium} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
