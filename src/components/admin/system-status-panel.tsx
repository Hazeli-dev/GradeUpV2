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
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
                  Rincian di bawah panel ini.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wide text-muted-foreground dark:border-slate-700/70">
                    <th className="py-2 pr-3 font-semibold">Job Database</th>
                    <th className="py-2 pr-3 font-semibold">Jadwal (UTC)</th>
                    <th className="py-2 pr-3 font-semibold">Terakhir Jalan</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {status.cron_jobs.map((job) => (
                    <tr
                      key={job.jobname}
                      className="border-b border-slate-100 last:border-0 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 font-medium">{job.jobname}</td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {job.schedule}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {formatDateTime(job.last_run_at)}
                      </td>
                      <td className="py-2.5">
                        <Badge
                          variant={
                            !job.active
                              ? "outline"
                              : job.last_status === "failed"
                                ? "danger"
                                : "outline"
                          }
                        >
                          {!job.active
                            ? "Nonaktif"
                            : job.last_status === "succeeded"
                              ? "Berhasil"
                              : job.last_status === "failed"
                                ? "Gagal"
                                : job.last_status || "Belum jalan"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {status.cron_jobs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-3 text-muted-foreground">
                        Tidak ada job otomatis GradeUp tercatat.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
