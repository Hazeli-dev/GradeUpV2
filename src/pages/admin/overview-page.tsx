import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ClipboardList,
  GraduationCap,
  Users,
  Wallet,
  RefreshCw,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  ChartCard,
  axisProps,
  categoryAxisProps,
  chartTooltipStyle,
  useNarrowChart,
} from "@/components/shared/chart-card";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { PaymentBadge } from "@/components/admin/badges";
import { SystemStatusPanel } from "@/components/admin/system-status-panel";
import { OnlineStudentsPanel } from "@/components/admin/online-students-panel";
import { PremiumPromoStatusPanel } from "@/components/admin/premium-promo-status-panel";
import {
  formatDate,
  formatRupiah,
  initials,
} from "@/utils/format";
import { CHART_COLORS } from "@/constants";
import { cn } from "@/lib/utils";

const donutColors = [
  CHART_COLORS.primary,
  CHART_COLORS.secondary,
  CHART_COLORS.accent,
];

// =====================================================
// DEKORASI VISUAL (tampilan saja, tidak interaktif)
// =====================================================

const panelSurface =
  "border border-slate-200/80 bg-white/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.35)] backdrop-blur-sm transition-colors duration-300 dark:border-slate-700/70 dark:bg-slate-900/85";

const heroPanel =
  "relative isolate overflow-hidden rounded-3xl border border-emerald-200/60 bg-gradient-to-br from-white via-emerald-50/80 to-teal-50/70 shadow-[0_24px_60px_-34px_rgba(15,118,110,0.45)] ring-1 ring-inset ring-white/60 transition-colors duration-300 dark:border-emerald-900/40 dark:from-slate-900 dark:via-emerald-950/40 dark:to-slate-900 dark:ring-white/5";

const insetPanel =
  "rounded-2xl border border-emerald-200/60 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20";

const chartSurface = `${panelSurface} rounded-3xl ring-1 ring-emerald-900/[0.04] dark:ring-white/5`;

const rowHover =
  "-mx-2 rounded-xl px-2 py-1.5 transition-colors duration-200 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30";

const patternLine =
  "[--gu-line:rgba(15,118,110,0.12)] dark:[--gu-line:rgba(52,211,153,0.10)]";

function AdminStyles() {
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
        from { opacity: 0; transform: translate3d(0, 12px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-drift { animation: gu-drift 22s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 26s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
      .gu-reveal-1 { animation-delay: 0.08s; }
      .gu-reveal-2 { animation-delay: 0.16s; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 44px 44px;
        -webkit-mask-image: radial-gradient(ellipse 80% 55% at 50% 30%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 80% 55% at 50% 30%, #000 20%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-reveal {
          animation: none !important;
        }
      }
    `}</style>
  );
}

/** Latar ambient untuk seluruh halaman. Diletakkan sebagai anak terakhir wrapper `relative isolate`. */
function AdminDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 !mt-0 overflow-hidden rounded-[2rem]"
    >
      <div
        className={`gu-grid absolute inset-0 opacity-70 ${patternLine}`}
      />
      <div className="gu-drift absolute -right-32 -top-24 h-[26rem] w-[26rem] rounded-full bg-emerald-300/30 blur-3xl dark:bg-emerald-500/10" />
      <div className="gu-drift-rev absolute -left-36 top-1/3 h-[24rem] w-[24rem] rounded-full bg-teal-300/25 blur-3xl dark:bg-teal-500/10" />
      <div className="absolute -bottom-32 right-1/4 h-[22rem] w-[22rem] rounded-full bg-emerald-200/30 blur-3xl dark:bg-emerald-600/10" />
      <div className="absolute right-[6%] top-24 h-56 w-56 rounded-full border border-emerald-300/30 dark:border-emerald-400/10" />
      <div className="absolute -left-8 bottom-32 h-32 w-32 rotate-12 rounded-[2rem] border border-teal-300/30 bg-gradient-to-br from-white/40 to-transparent dark:border-teal-400/10 dark:from-white/5" />
    </div>
  );
}

/** Dekorasi kecil di dalam panel (butuh parent `relative isolate overflow-hidden`). */
function PanelGlow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-300/35 blur-3xl dark:bg-emerald-500/15" />
      <div className="absolute -bottom-24 left-1/4 h-48 w-48 rounded-full bg-teal-300/30 blur-3xl dark:bg-teal-500/10" />
      <div className="absolute -right-10 -top-14 h-44 w-44 rounded-full border border-emerald-300/40 dark:border-emerald-400/10" />
      <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent dark:via-emerald-500/30" />
    </div>
  );
}

/** Pembungkus kartu statistik: efek angkat dan cahaya emerald saat hover. */
function StatFrame({
  children,
  delay = "",
}: {
  children: React.ReactNode;
  delay?: string;
}) {
  return (
    <div
      className={`gu-reveal ${delay} group relative isolate transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1 -z-10 rounded-3xl bg-emerald-400/0 blur-xl transition-colors duration-500 group-hover:bg-emerald-400/20 dark:group-hover:bg-emerald-500/15"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 z-10 h-px bg-gradient-to-r from-transparent via-emerald-400/0 to-transparent transition-colors duration-500 group-hover:via-emerald-400/70"
      />
      {children}
    </div>
  );
}

// =====================================================
// TYPES
// =====================================================

type MonthlyData = {
  bulan: string;
  pendaftar: number;
  pengguna: number;
  pendapatan: number;
};

type PlanRevenue = {
  name: string;
  value: number;
};

type RecentUser = {
  id: string;
  name: string;
  joinedAt: string;
  plan: string;
};

type RecentTransaction = {
  id: string;
  userName: string;
  amount: number;
  status: string;
  createdAt: string;
};

type RecentExamActivity = {
  id: string;
  studentName: string;
  examTitle: string;
  // "in_progress" hanya untuk sesi yang masih dalam batas durasi
  // paket; sesi kedaluwarsa / paketnya hilang berstatus "expired"
  // dari server dan tidak boleh ditampilkan sebagai sedang
  // mengerjakan. "completed" berarti ujian selesai.
  status: string;
  // Waktu MULAI sesi (exam_attempts.created_at). Tabel attempt
  // tidak punya completed_at, jadi ini bukan waktu selesai.
  startedAt: string;
  expiresAt: string | null;
};

// Bentuk hasil RPC get_admin_overview(): seluruh statistik
// dihitung di server, browser tidak lagi menarik semua profil,
// paket, attempt, dan transaksi (mentok 1.000 baris PostgREST).
type OverviewData = {
  // Waktu server menghasilkan data (generated_at dari RPC),
  // bukan jam render browser.
  generatedAt: string | null;
  totalStudents: number;
  activeStudents30d: number;
  examStudentsInProgress: number;
  examSessionsInProgress: number;
  recentExamActivity: RecentExamActivity[];
  premiumActive: number;
  examPackagesTotal: number;
  examPackagesPublished: number;
  revenueCurrentMonth: number;
  monthly: MonthlyData[];
  revenueByPlan: PlanRevenue[];
  recentStudents: RecentUser[];
  recentTransactions: RecentTransaction[];
};

const emptyData: OverviewData = {
  generatedAt: null,
  totalStudents: 0,
  activeStudents30d: 0,
  examStudentsInProgress: 0,
  examSessionsInProgress: 0,
  recentExamActivity: [],
  premiumActive: 0,
  examPackagesTotal: 0,
  examPackagesPublished: 0,
  revenueCurrentMonth: 0,
  monthly: [],
  revenueByPlan: [],
  recentStudents: [],
  recentTransactions: [],
};

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getMonthLabel(date: Date) {
  return date.toLocaleDateString("id-ID", {
    month: "short",
    year: "2-digit",
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "Tanggal tidak tersedia";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeOverview(raw: Record<string, unknown>): OverviewData {
  const monthly = Array.isArray(raw.monthly) ? raw.monthly : [];
  const revenueByPlan = Array.isArray(raw.revenue_by_plan)
    ? raw.revenue_by_plan
    : [];
  const recentStudents = Array.isArray(raw.recent_students)
    ? raw.recent_students
    : [];
  const recentTransactions = Array.isArray(raw.recent_transactions)
    ? raw.recent_transactions
    : [];
  const recentExamActivity = Array.isArray(raw.recent_exam_activity)
    ? raw.recent_exam_activity
    : [];

  return {
    generatedAt:
      typeof raw.generated_at === "string" && raw.generated_at
        ? raw.generated_at
        : null,
    totalStudents: num(raw.total_students),
    activeStudents30d: num(raw.active_students_30d),
    examStudentsInProgress: num(raw.exam_students_in_progress),
    examSessionsInProgress: num(raw.exam_sessions_in_progress),
    recentExamActivity: recentExamActivity.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      return {
        id: String(item.id ?? ""),
        studentName: String(item.student_name ?? "Siswa GradeUp"),
        examTitle: String(
          item.exam_title ?? "Paket ujian sudah tidak tersedia"
        ),
        status: String(item.status ?? ""),
        startedAt: String(item.started_at ?? ""),
        expiresAt:
          typeof item.expires_at === "string" && item.expires_at
            ? item.expires_at
            : null,
      };
    }),
    premiumActive: num(raw.premium_active),
    examPackagesTotal: num(raw.exam_packages_total),
    examPackagesPublished: num(raw.exam_packages_published),
    revenueCurrentMonth: num(raw.revenue_current_month),
    monthly: monthly.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      const monthStart = new Date(`${String(item.month_start ?? "")}T00:00:00`);
      return {
        bulan: Number.isNaN(monthStart.getTime())
          ? String(item.month_start ?? "")
          : getMonthLabel(monthStart),
        pendaftar: num(item.registrations),
        pengguna: num(item.cumulative_students),
        pendapatan: num(item.revenue),
      };
    }),
    revenueByPlan: revenueByPlan.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      return {
        name: String(item.name ?? "Paket lainnya"),
        value: num(item.value),
      };
    }),
    recentStudents: recentStudents.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      return {
        id: String(item.id ?? ""),
        name: String(item.name ?? "Pengguna GradeUp"),
        joinedAt: String(item.joined_at ?? ""),
        plan: String(item.plan ?? "Gratis"),
      };
    }),
    recentTransactions: recentTransactions.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      return {
        id: String(item.id ?? ""),
        userName: String(item.user_name ?? "Pengguna"),
        amount: num(item.amount),
        status: String(item.status ?? "pending"),
        createdAt: String(item.created_at ?? ""),
      };
    }),
  };
}

// =====================================================
// HALAMAN OVERVIEW ADMIN
// =====================================================

export default function AdminOverviewPage() {
  const narrowChart = useNarrowChart();
  const [data, setData] = useState<OverviewData>(emptyData);
  // loading hanya untuk muatan pertama (skeleton). Refresh
  // berikutnya memakai refreshing agar data lama tetap tampil.
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(
    null
  );
  const hasDataRef = useRef(false);
  const inFlightRef = useRef(false);

  const loadOverview = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (hasDataRef.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const { data: result, error: rpcError } = await supabase.rpc(
        "get_admin_overview"
      );

      if (rpcError) {
        const message = rpcError.message || "";
        const friendly =
          rpcError.code === "PGRST202" ||
          /get_admin_overview/i.test(message)
            ? "Overview belum tersedia di database. Fungsi get_admin_overview belum diterapkan."
            : `Gagal memuat overview admin: ${message}`;
        if (hasDataRef.current) {
          // Refresh gagal: data lama dipertahankan, cukup
          // tampilkan peringatan kecil di strip status.
          setRefreshError(friendly);
        } else {
          setError(friendly);
        }
      } else if (result && typeof result === "object") {
        setData(
          normalizeOverview(result as Record<string, unknown>)
        );
        hasDataRef.current = true;
        setError(null);
        setRefreshError(null);
      } else if (hasDataRef.current) {
        setRefreshError("Data overview tidak diterima dari server.");
      } else {
        setError("Data overview tidak diterima dari server.");
      }
    } catch (err) {
      const friendly = `Gagal memuat overview admin: ${
        err instanceof Error ? err.message : String(err)
      }`;
      if (hasDataRef.current) {
        setRefreshError(friendly);
      } else {
        setError(friendly);
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Auto-refresh tiap 30 detik, hanya saat tab terlihat.
  // Saat tab kembali terlihat, langsung refresh sekali agar
  // angka "sedang mengerjakan" tidak basi.
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadOverview();
      }
    }, 30_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadOverview();
      }
    };
    document.addEventListener(
      "visibilitychange",
      onVisibilityChange
    );

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange
      );
    };
  }, [loadOverview]);

  const totalUsers = data.totalStudents;
  const activeStudents = data.activeStudents30d;
  const publishedPackages = data.examPackagesPublished;
  const currentMonthRevenue = data.revenueCurrentMonth;
  const monthlyData = data.monthly;
  const revenueByPlan = data.revenueByPlan;
  const recentUsers = data.recentStudents;
  const recentTransactions = data.recentTransactions;

  // ===================================================
  // LOADING DAN ERROR
  // ===================================================

  if (loading) {
    return <PageSkeleton />;
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => void loadOverview()}
      />
    );
  }

  // ===================================================
  // TAMPILAN OVERVIEW ADMIN
  // ===================================================

  return (
    <div className="relative isolate space-y-6">
      <AdminStyles />

      <div className={cn(heroPanel, "gu-reveal p-4 sm:p-6")}>
        <PanelGlow />

        <PageHeader
          title="Overview Admin"
          description="Pantau kondisi dan perkembangan platform GradeUp. Data diperbarui otomatis tiap 30 detik saat tab terlihat."
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadOverview()}
              disabled={loading || refreshing}
              className="gap-2 rounded-xl border-slate-300 bg-white/80 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-teal-700 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={cn(
                  "h-4 w-4",
                  refreshing && "animate-spin"
                )}
              />
              Muat Ulang
            </Button>
          }
        />
      </div>

      <div
        className={cn(
          panelSurface,
          "gu-reveal gu-reveal-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
        )}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
            <FileSpreadsheet className="h-4 w-4" />
          </span>

          <div>
            <p className="flex items-center gap-2 text-sm font-medium">
              Data dashboard
              <span
                aria-hidden="true"
                className="relative flex h-2 w-2"
              >
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400/70 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              Terhubung langsung dengan database Supabase,
              diperbarui otomatis tiap 30 detik saat tab terlihat
            </p>
            {refreshError ? (
              <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                Pembaruan terakhir gagal, menampilkan data
                terakhir yang berhasil dimuat. {refreshError}
              </p>
            ) : null}
          </div>
        </div>

        <Badge variant="outline">
          {data.generatedAt
            ? `Diperbarui ${formatDateTime(data.generatedAt)}`
            : "Waktu pembaruan tidak tersedia"}
        </Badge>
      </div>

      {/* STATISTIK UTAMA */}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatFrame>
          <StatCard
            label="Total Pengguna"
            value={totalUsers.toLocaleString("id-ID")}
            icon={Users}
            hint="Siswa terdaftar"
          />
        </StatFrame>

        <StatFrame delay="gu-reveal-1">
          <StatCard
            label="Siswa Aktif 30 Hari"
            value={activeStudents.toLocaleString("id-ID")}
            icon={GraduationCap}
            hint="Menyelesaikan ujian dalam 30 hari"
          />
        </StatFrame>

        <StatFrame delay="gu-reveal-2">
          <StatCard
            label="Paket Ujian"
            value={String(data.examPackagesTotal)}
            icon={ClipboardList}
            hint={`${publishedPackages} paket dipublikasikan`}
          />
        </StatFrame>

        <StatFrame delay="gu-reveal-2">
          <StatCard
            label="Pendapatan"
            value={formatRupiah(currentMonthRevenue)}
            icon={Wallet}
            hint="Transaksi Production settlement bulan ini"
          />
        </StatFrame>
      </div>

      {/* SEDANG MENGERJAKAN UJIAN + AKTIVITAS UJIAN TERBARU */}

      <Card className={cn(chartSurface, "overflow-hidden")}>
        <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-emerald-200/50 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-slate-800/40">
          <CardTitle>Sedang Mengerjakan Ujian</CardTitle>

          <Badge
            variant={
              data.examSessionsInProgress > 0
                ? "default"
                : "muted"
            }
          >
            Sekarang
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-3xl font-bold tracking-tight">
              {data.examStudentsInProgress.toLocaleString(
                "id-ID"
              )}{" "}
              siswa
              <span className="text-muted-foreground">
                {" "}
                /{" "}
                {data.examSessionsInProgress.toLocaleString(
                  "id-ID"
                )}{" "}
                sesi
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              {data.examSessionsInProgress > 0
                ? "Sesi ujian yang masih dalam batas durasi paketnya."
                : "Saat ini tidak ada siswa yang sedang mengerjakan ujian."}
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold">
              Aktivitas Ujian Terbaru
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Maksimal 10 sesi terakhir menurut waktu mulai
              ujian.
            </p>

            {data.recentExamActivity.length > 0 ? (
              <div className="mt-3 space-y-1">
                {data.recentExamActivity.map((activity) => (
                  <div
                    key={activity.id}
                    className={`flex items-center gap-3 ${rowHover}`}
                  >
                    <Avatar className="h-9 w-9 shrink-0 ring-2 ring-emerald-200/70 dark:ring-emerald-900/60">
                      <AvatarFallback>
                        {initials(activity.studentName)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {activity.studentName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {activity.examTitle}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Mulai{" "}
                        {formatDateTime(activity.startedAt)}
                        {activity.status === "in_progress" &&
                        activity.expiresAt
                          ? `, batas ${formatDateTime(
                              activity.expiresAt
                            )}`
                          : ""}
                      </p>
                    </div>

                    <Badge
                      variant={
                        activity.status === "in_progress"
                          ? "default"
                          : activity.status === "completed"
                            ? "muted"
                            : "outline"
                      }
                      className={
                        activity.status === "expired"
                          ? "shrink-0 border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300"
                          : "shrink-0"
                      }
                    >
                      {activity.status === "in_progress"
                        ? "Sedang mengerjakan"
                        : activity.status === "completed"
                          ? "Selesai"
                          : "Belum selesai (kedaluwarsa)"}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 py-4 text-center text-sm text-muted-foreground">
                Belum ada aktivitas ujian.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* SISWA ONLINE: heartbeat 5 menit + aktif 15 menit */}
      <OnlineStudentsPanel />

      {/* STATUS SISTEM: database, backup, pembersihan, cron */}
      <SystemStatusPanel />

      {/* PROMO 100 PERTAMA + PENGGINAT PREMIUM */}
      <PremiumPromoStatusPanel />

      {/* GRAFIK PENDAFTAR DAN PENDAPATAN */}

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          title="Pertumbuhan Pendaftar"
          description="Jumlah pendaftar baru setiap bulan"
          className={cn("lg:col-span-2", chartSurface)}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyData}
              margin={{
                top: 8,
                right: 12,
                left: 0,
                bottom: 0,
              }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="hsl(var(--border))"
              />

              <XAxis dataKey="bulan" {...axisProps} {...categoryAxisProps(narrowChart)} />
              <YAxis {...axisProps} width={40} />

              <Tooltip
                {...chartTooltipStyle}
                formatter={(value) => [
                  Number(value).toLocaleString("id-ID"),
                  "Pendaftar baru",
                ]}
              />

              <Bar
                dataKey="pendaftar"
                name="Pendaftar baru"
                fill={CHART_COLORS.primary}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Pendapatan per Paket"
          description="Komposisi transaksi Production berhasil dalam 6 bulan terakhir"
          className={chartSurface}
        >
          {revenueByPlan.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={revenueByPlan}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  stroke="none"
                >
                  {revenueByPlan.map((_, index) => (
                    <Cell
                      key={index}
                      fill={
                        donutColors[index % donutColors.length]
                      }
                    />
                  ))}
                </Pie>

                <Tooltip
                  {...chartTooltipStyle}
                  formatter={(value) =>
                    formatRupiah(Number(value))
                  }
                />

                <Legend
                  iconType="circle"
                  wrapperStyle={{ fontSize: 11 }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full min-h-48 items-center justify-center text-center">
              <div>
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Wallet className="h-7 w-7" />
                </span>
                <p className="mt-3 text-sm font-medium">
                  Belum ada transaksi Production
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Data pendapatan akan muncul setelah pembayaran Production berhasil.
                </p>
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      {/* GRAFIK PERTUMBUHAN PENGGUNA */}

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          title="Pertumbuhan Total Pengguna"
          description="Akumulasi siswa terdaftar selama 6 bulan"
          className={chartSurface}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={monthlyData}
              margin={{
                top: 8,
                right: 8,
                left: 0,
                bottom: 0,
              }}
            >
              <defs>
                <linearGradient
                  id="growthFill"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={CHART_COLORS.secondary}
                    stopOpacity={0.45}
                  />
                  <stop
                    offset="100%"
                    stopColor={CHART_COLORS.secondary}
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="hsl(var(--border))"
              />

              <XAxis dataKey="bulan" {...axisProps} {...categoryAxisProps(narrowChart)} />
              <YAxis {...axisProps} width={40} />

              <Tooltip
                {...chartTooltipStyle}
                formatter={(value) => [
                  Number(value).toLocaleString("id-ID"),
                  "Total pengguna",
                ]}
              />

              <Area
                type="monotone"
                dataKey="pengguna"
                name="Total pengguna"
                stroke={CHART_COLORS.primary}
                strokeWidth={3}
                fill="url(#growthFill)"
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* REGISTRASI TERBARU */}

        <Card className={cn(chartSurface, "overflow-hidden")}>
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-emerald-200/50 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-slate-800/40">
            <CardTitle>Registrasi Terbaru</CardTitle>

            <Button
              asChild
              variant="ghost"
              size="sm"
              className="rounded-xl hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
            >
              <Link to="/admin/users">Semua</Link>
            </Button>
          </CardHeader>

          <CardContent className="space-y-4 pt-5">
            {recentUsers.length > 0 ? (
              recentUsers.map((user) => (
                <div
                  key={user.id}
                  className={`flex items-center gap-3 ${rowHover}`}
                >
                  <Avatar className="h-9 w-9 ring-2 ring-emerald-200/70 dark:ring-emerald-900/60">
                    <AvatarFallback>
                      {initials(user.name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {user.name}
                    </p>

                    <p className="truncate text-xs text-muted-foreground">
                      {user.joinedAt
                        ? formatDate(user.joinedAt)
                        : "Tanggal tidak tersedia"}
                    </p>
                  </div>

                  <Badge
                    variant={
                      user.plan === "Premium"
                        ? "default"
                        : "muted"
                    }
                  >
                    {user.plan}
                  </Badge>
                </div>
              ))
            ) : (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Users className="h-7 w-7" />
                </span>
                <p className="mt-3 text-sm font-medium">
                  Belum ada siswa
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Registrasi siswa akan muncul di sini.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* TRANSAKSI TERBARU */}

        <Card className={cn(chartSurface, "overflow-hidden")}>
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-emerald-200/50 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-slate-800/40">
            <CardTitle>Transaksi Terbaru</CardTitle>

            <Button
              asChild
              variant="ghost"
              size="sm"
              className="rounded-xl hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
            >
              <Link to="/admin/transactions">Semua</Link>
            </Button>
          </CardHeader>

          <CardContent className="space-y-4 pt-5">
            {recentTransactions.length > 0 ? (
              recentTransactions.map((transaction) => (
                <div
                  key={transaction.id}
                  className={`flex items-center justify-between gap-3 ${rowHover}`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {transaction.userName}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {formatRupiah(transaction.amount)}
                    </p>

                    <p className="text-[11px] text-muted-foreground">
                      {transaction.createdAt
                        ? formatDate(transaction.createdAt)
                        : "Tanggal tidak tersedia"}
                    </p>
                  </div>

                  <PaymentBadge
                    status={
                      transaction.status === "settlement"
                        ? "Berhasil"
                        : transaction.status === "pending"
                          ? "Menunggu"
                          : transaction.status === "refund"
                            ? "Refund"
                            : "Gagal"
                    }
                  />
                </div>
              ))
            ) : (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Wallet className="h-7 w-7" />
                </span>

                <p className="mt-3 text-sm font-medium">
                  Belum ada transaksi Production
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Transaksi Production pengguna akan muncul di sini.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* KETERANGAN STATISTIK */}

      <div className={cn(insetPanel, "flex items-start gap-3 p-4")}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
          <AlertCircle className="h-4 w-4" />
        </span>

        <div>
          <p className="text-sm font-medium">
            Keterangan statistik
          </p>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Pendapatan dan grafik transaksi hanya menghitung
            transaksi Duitku Production yang berstatus settlement.
            Transaksi Sandbox dan transaksi tanpa identitas Merchant
            Code Production tidak disertakan. Siswa Aktif 30 Hari
            adalah siswa unik yang menyelesaikan ujian dalam 30 hari
            terakhir, bukan yang sedang online. Sedang Mengerjakan
            Ujian menghitung sesi berstatus in_progress yang paketnya
            masih ada dan waktu mulainya ditambah durasi paket
            (duration atau duration_minutes, bawaan 30 menit, minimal
            1 menit) belum lewat; sesi yang sudah kedaluwarsa atau
            paketnya sudah tidak tersedia tidak dihitung dan pada
            daftar aktivitas ditandai Belum selesai (kedaluwarsa).
            Waktu pada daftar aktivitas adalah waktu mulai sesi,
            bukan waktu selesai. Paket ujian dihitung dari seluruh
            data exam_packages, sedangkan jumlah paket dipublikasikan
            menggunakan is_published atau status Published. Grafik
            pertumbuhan menampilkan data registrasi, bukan jumlah
            pengunjung website. Seluruh data diperbarui otomatis tiap
            30 detik saat tab terlihat, dan badge Diperbarui memakai
            waktu server menghasilkan data.
          </p>
        </div>
      </div>

      <AdminDecor />
    </div>
  );
}
