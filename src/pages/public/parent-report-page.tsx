import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Award,
  BookOpen,
  CalendarCheck2,
  ClipboardList,
  Flame,
  GraduationCap,
  Link2Off,
  Trophy,
  Zap,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { resolveAvatarSrc } from "@/data/avatar-options";
import {
  fetchParentReport,
  type ParentReport,
} from "@/services/parent-report.service";
import { initials } from "@/utils/format";
import { cn } from "@/lib/utils";

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="card-premium">
      <CardContent className="space-y-1.5 p-5">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
          {icon}
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </p>
        </div>
        <p className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {value}
        </p>
        {hint && (
          <p className="text-sm text-slate-500 dark:text-slate-400">{hint}</p>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Halaman publik laporan orang tua: /laporan/:token
 * Tanpa login, tanpa menu dashboard. Hanya ringkasan belajar anak
 * pemilik tautan; tidak ada data pribadi.
 */
export default function ParentReportPage() {
  const { token } = useParams<{ token: string }>();
  const [report, setReport] = useState<ParentReport | null>(null);
  const [expiredAt, setExpiredAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setLoading(false);
      return;
    }
    void fetchParentReport(token).then((result) => {
      if (cancelled) return;
      if (result.status === "ok") {
        setReport(result.report);
      } else if (result.status === "expired") {
        setExpiredAt(result.expiresAt ?? "");
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const avatarSrc = report ? resolveAvatarSrc(report.avatarUrl) : null;
  const lastActivity = report ? formatDate(report.lastActivityAt) : null;

  return (
    <div className="page-bg-fresh min-h-screen">
      <header className="border-b border-emerald-900/10 bg-white/80 backdrop-blur dark:border-emerald-400/10 dark:bg-slate-950/70">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-emerald-950 dark:text-white">
              Grade<span className="text-emerald-600">Up</span>
            </span>
          </Link>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Laporan Orang Tua
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Memuat laporan belajar...
            </p>
          </div>
        ) : !report ? (
          <Card className="card-premium">
            <CardContent className="flex flex-col items-center px-6 py-14 text-center">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Link2Off className="h-6 w-6" />
              </span>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {expiredAt !== null
                  ? "Tautan laporan ini sudah kedaluwarsa"
                  : "Tautan laporan tidak ditemukan atau sudah dimatikan"}
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                {expiredAt !== null
                  ? `Tautan laporan berlaku 90 hari${
                      formatDate(expiredAt)
                        ? ` dan berakhir pada ${formatDate(expiredAt)}`
                        : ""
                    }. Minta anak Anda membuat tautan laporan baru dari menu Pengaturan di akun GradeUp-nya, lalu kirimkan tautan baru itu kepada Anda.`
                  : "Periksa kembali tautan yang dibagikan anak Anda, atau minta anak Anda membuat tautan laporan baru dari menu Pengaturan di akun GradeUp-nya."}
              </p>
              <Button asChild className="mt-6">
                <Link to="/">Ke Beranda GradeUp</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Kepala laporan */}
            <section className="relative overflow-hidden rounded-3xl bg-emerald-900 px-6 py-8 text-white shadow-lg sm:px-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl"
              />
              <div className="relative flex flex-wrap items-center gap-5">
                <Avatar className="h-20 w-20 shrink-0 ring-4 ring-white/25">
                  {avatarSrc && (
                    <AvatarImage src={avatarSrc} alt={report.displayName} />
                  )}
                  <AvatarFallback className="bg-emerald-100 text-xl font-extrabold text-emerald-800">
                    {initials(report.displayName)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
                    Laporan Belajar
                  </p>
                  <h1 className="mt-1 break-words text-3xl font-extrabold tracking-tight">
                    {report.displayName}
                  </h1>
                  <p className="mt-1.5 text-sm text-emerald-100/90">
                    Level {report.level} ·{" "}
                    {report.totalXp.toLocaleString("id-ID")} XP musim ini
                    {lastActivity &&
                      ` · terakhir belajar ${lastActivity}`}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3">
                  <Flame
                    className={cn(
                      "h-7 w-7",
                      report.currentStreak > 0
                        ? "text-orange-400"
                        : "text-slate-400"
                    )}
                  />
                  <div>
                    <p className="text-xl font-extrabold leading-none">
                      {report.currentStreak} hari
                    </p>
                    <p className="mt-1 text-xs text-emerald-100/80">
                      beruntun · terpanjang {report.longestStreak} hari
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Ringkasan minggu ini */}
            <section className="space-y-3">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Minggu Ini
              </h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard
                  icon={<BookOpen className="h-4 w-4" />}
                  label="Materi Selesai"
                  value={String(report.lessonsCompleted7d)}
                  hint={`${report.lessonsCompletedTotal} materi selesai sepanjang waktu`}
                />
                <StatCard
                  icon={<ClipboardList className="h-4 w-4" />}
                  label="Ujian Selesai"
                  value={String(report.examsCompleted7d)}
                  hint="dalam 7 hari terakhir"
                />
                <StatCard
                  icon={<Trophy className="h-4 w-4" />}
                  label="Rata-rata Nilai"
                  value={
                    report.examAverage7d === null
                      ? "-"
                      : String(report.examAverage7d)
                  }
                  hint="dari ujian yang dijawab minggu ini"
                />
              </div>
            </section>

            {/* Ujian terakhir */}
            <section className="space-y-3">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Ujian Terakhir
              </h2>
              <Card className="card-premium">
                <CardContent className="p-0">
                  {report.recentExams.length === 0 ? (
                    <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Belum ada ujian yang diselesaikan.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {report.recentExams.map((exam, index) => (
                        <li
                          key={`${exam.title}-${exam.createdAt ?? index}`}
                          className="flex items-center gap-3 px-5 py-3.5"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            <ClipboardList className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-bold text-slate-900 dark:text-white">
                              {exam.title}
                            </p>
                            <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <CalendarCheck2 className="h-3.5 w-3.5" />
                              {formatDate(exam.createdAt) ?? "-"}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-sm font-extrabold text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Nilai {exam.score ?? "-"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </section>

            {/* Badge */}
            <section className="space-y-3">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Badge yang Terbuka
              </h2>
              <Card className="card-premium">
                <CardContent className="p-5">
                  {report.badges.length === 0 ? (
                    <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                      Belum ada badge yang terbuka. Terus semangati anak Anda
                      untuk belajar setiap hari!
                    </p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {report.badges.map((badge) => (
                        <li
                          key={badge}
                          className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-sm font-bold text-amber-800 ring-1 ring-inset ring-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200"
                        >
                          <Award className="h-4 w-4 text-amber-500" />
                          {badge}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </section>

            <p className="flex items-center justify-center gap-1.5 pb-4 text-center text-xs text-slate-500 dark:text-slate-400">
              <Zap className="h-3.5 w-3.5 text-emerald-600" />
              Laporan ini dibuat otomatis oleh GradeUp dari aktivitas
              belajar anak Anda.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
