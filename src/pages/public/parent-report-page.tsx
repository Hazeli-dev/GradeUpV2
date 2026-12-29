import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { GraduationCap, Link2Off } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ParentReportView,
  formatParentReportDate,
} from "@/components/shared/parent-report-view";
import {
  fetchParentReport,
  type ParentReport,
} from "@/services/parent-report.service";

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
                      formatParentReportDate(expiredAt)
                        ? ` dan berakhir pada ${formatParentReportDate(expiredAt)}`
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
            <ParentReportView report={report} />
          </>
        )}
      </main>
    </div>
  );
}
