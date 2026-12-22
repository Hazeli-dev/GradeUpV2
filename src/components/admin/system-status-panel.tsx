import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Database,
  HardDriveDownload,
  RefreshCw,
  ServerCog,
  UserX,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Panel Status Sistem di Overview admin.
// Seluruh angka dari RPC get_admin_system_status() (admin-only).
// Bila SQL belum diterapkan, panel menampilkan keterangan
// "belum tersedia", bukan angka karangan.

interface CronJob {
  jobname: string;
  schedule: string;
  active: boolean;
  last_run_at: string | null;
  last_status: string | null;
  last_message: string | null;
}

interface BackupStatus {
  last_backup_at?: string;
  tables?: number;
  rows?: number;
  bytes?: number;
  ok?: boolean;
}

interface SystemStatus {
  database_bytes: number;
  database_limit_bytes: number;
  database_percent: number;
  database_remaining_bytes: number;
  warning: boolean;
  public_tables: number;
  approx_rows: number;
  backup_status: BackupStatus | null;
  cleanup: { enabled: boolean; months: number; candidate_count: number };
  cron_jobs: CronJob[];
  generated_at: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return "-";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toLocaleString("id-ID", { maximumFractionDigits: 2 })} GB`;
  return `${mb.toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return (
    date.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

const JOB_LABELS: Record<string, string> = {
  "gradeup-bersihkan-audit-log": "Bersihkan log audit",
  "gradeup-bersihkan-klaim-push": "Bersihkan klaim notifikasi",
  "gradeup-clear-expired-answers": "Bersihkan riwayat pengerjaan lama",
  "gradeup-hapus-user-tidak-aktif": "Hapus siswa Free tidak aktif",
  "gradeup-kedaluwarsa-pending": "Kedaluwarsakan pembayaran tertunda",
  "gradeup-pengingat-belajar": "Pengingat belajar",
  "gradeup-pengingat-premium": "Pengingat Premium",
  "gradeup-season-auto-reset": "Reset musim otomatis",
};

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

// Jadwal cron database tersimpan dalam UTC; tampilkan sebagai
// bahasa manusia WIB (UTC+7) agar mudah dipantau.
function humanSchedule(schedule: string): string {
  const parts = schedule.trim().split(/\s+/);
  if (parts.length !== 5) return schedule;
  const [minuteRaw, hourRaw, dayOfMonth, month, dayOfWeek] = parts;
  const minute = Number(minuteRaw);
  const hourUtc = Number(hourRaw);
  if (!Number.isInteger(minute) || !Number.isInteger(hourUtc)) return schedule;
  const totalMinutes = hourUtc * 60 + minute + 7 * 60;
  const dayShift = Math.floor(totalMinutes / (24 * 60));
  const wibMinutes = totalMinutes % (24 * 60);
  const time = `${String(Math.floor(wibMinutes / 60)).padStart(2, "0")}.${String(
    wibMinutes % 60,
  ).padStart(2, "0")} WIB`;
  if (month !== "*") return schedule;
  if (dayOfMonth === "*" && dayOfWeek === "*") return `Setiap hari ${time}`;
  if (dayOfMonth === "*" && /^\d$/.test(dayOfWeek)) {
    const day = DAY_NAMES[(Number(dayOfWeek) + dayShift) % 7];
    return `Setiap ${day} ${time}`;
  }
  if (/^\d{1,2}$/.test(dayOfMonth) && dayOfWeek === "*") {
    return `Tanggal ${Number(dayOfMonth) + dayShift} tiap bulan ${time}`;
  }
  return schedule;
}

function jobStatus(job: CronJob): { label: string; className: string } {
  if (!job.active)
    return { label: "Nonaktif", className: "border-slate-300 text-slate-500" };
  if (job.last_status === "failed")
    return { label: "Gagal", className: "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300" };
  if (job.last_status === "succeeded")
    return { label: "Berhasil", className: "border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300" };
  return { label: "Belum jalan", className: "border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300" };
}

export function SystemStatusPanel() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc(
      "get_admin_system_status",
    );
    if (rpcError) {
      setStatus(null);
      setError(
        /get_admin_system_status|function/i.test(rpcError.message)
          ? "Status sistem belum tersedia di database. Fungsi get_admin_system_status belum diterapkan."
          : `Gagal memuat status sistem: ${rpcError.message}`,
      );
    } else {
      setStatus(data as SystemStatus);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const percent = status
    ? Math.min(100, Math.max(0, Number(status.database_percent) || 0))
    : 0;

  return (
    <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
            <ServerCog className="h-4 w-4" />
          </span>
          Status Sistem
        </CardTitle>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="gap-2 rounded-xl"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Muat Ulang
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {loading && !status ? (
          <p className="text-sm text-muted-foreground">Memuat status sistem…</p>
        ) : error ? (
          <p className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </p>
        ) : status ? (
          <>
            {status.warning && (
              <p className="flex items-start gap-2 rounded-2xl border border-red-300/70 bg-red-50 p-4 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Ukuran database sudah mencapai {formatBytes(status.database_bytes)}{" "}
                (ambang peringatan 400 MB dari batas Free 500 MB). Segera
                periksa pertumbuhan data sebelum penuh.
              </p>
            )}

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Database className="h-4 w-4" /> Database
                </p>
                <p className="mt-2 text-xl font-extrabold">
                  {formatBytes(status.database_bytes)}
                  <span className="text-sm font-medium text-muted-foreground">
                    {" "}
                    / {formatBytes(status.database_limit_bytes)}
                  </span>
                </p>
                <div
                  className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full rounded-full ${
                      status.warning ? "bg-red-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {percent.toLocaleString("id-ID")}% terpakai, sisa{" "}
                  {formatBytes(status.database_remaining_bytes)} ·{" "}
                  {status.public_tables} tabel, ±
                  {Number(status.approx_rows).toLocaleString("id-ID")} baris
                  (perkiraan)
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <HardDriveDownload className="h-4 w-4" /> Backup Terakhir
                </p>
                {status.backup_status?.last_backup_at ? (
                  <>
                    <p className="mt-2 text-base font-bold">
                      {formatDateTime(status.backup_status.last_backup_at)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {status.backup_status.ok === false
                        ? "Backup terakhir dilaporkan gagal."
                        : "Backup terakhir berhasil."}
                      {typeof status.backup_status.tables === "number" &&
                        ` ${status.backup_status.tables} tabel`}
                      {typeof status.backup_status.rows === "number" &&
                        `, ${status.backup_status.rows.toLocaleString("id-ID")} baris`}
                      {typeof status.backup_status.bytes === "number" &&
                        `, ${formatBytes(status.backup_status.bytes)}`}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Belum tercatat di database.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <UserX className="h-4 w-4" /> Pembersihan Pengguna
                </p>
                <p className="mt-2 text-xl font-extrabold">
                  {status.cleanup.candidate_count.toLocaleString("id-ID")}
                  <span className="text-sm font-medium text-muted-foreground">
                    {" "}
                    kandidat
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Siswa Free tidak aktif {status.cleanup.months} bulan ·{" "}
                  {status.cleanup.enabled ? "aktif" : "nonaktif"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <CalendarClock className="h-4 w-4" /> Jadwal Otomatis
                </p>
                <p className="mt-2 text-xl font-extrabold">
                  {status.cron_jobs.filter((job) => job.active).length}
                  <span className="text-sm font-medium text-muted-foreground">
                    {" "}
                    / {status.cron_jobs.length} job aktif
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {status.cron_jobs.some(
                    (job) => job.active && job.last_status === "failed",
                  )
                    ? "Ada job yang gagal — buka rincian di bawah."
                    : "Semua job aktif berjalan normal."}
                </p>
              </div>
            </div>

            <details className="group rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <span>Rincian jadwal otomatis</span>
                <span className="text-xs font-medium text-teal-700 group-open:hidden dark:text-emerald-300">
                  Lihat semua {status.cron_jobs.length} job
                </span>
                <span className="hidden text-xs font-medium text-teal-700 group-open:inline dark:text-emerald-300">
                  Tutup rincian
                </span>
              </summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {[...status.cron_jobs]
                  .sort((a, b) => {
                    const rank = (job: CronJob) =>
                      job.active && job.last_status === "failed"
                        ? 0
                        : !job.active
                          ? 1
                          : 2;
                    return rank(a) - rank(b) || a.jobname.localeCompare(b.jobname);
                  })
                  .map((job) => {
                    const statusLabel = jobStatus(job);
                    return (
                      <li
                        key={job.jobname}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">
                            {JOB_LABELS[job.jobname] ?? job.jobname}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {humanSchedule(job.schedule)}
                            {job.last_run_at
                              ? ` · terakhir jalan ${formatDateTime(job.last_run_at)}`
                              : " · belum pernah jalan"}
                          </p>
                        </div>
                        <Badge variant="outline" className={statusLabel.className}>
                          {statusLabel.label}
                        </Badge>
                      </li>
                    );
                  })}
                {status.cron_jobs.length === 0 && (
                  <li className="px-4 py-3 text-sm text-muted-foreground">
                    Tidak ada job otomatis GradeUp tercatat.
                  </li>
                )}
              </ul>
            </details>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
