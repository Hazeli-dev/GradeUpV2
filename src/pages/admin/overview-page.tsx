import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  ClipboardList,
  GraduationCap,
  Users,
  Wallet,
  RefreshCw,
  AlertCircle,
  Crown,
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
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { PaymentBadge } from "@/components/admin/badges";
import { SystemStatusPanel } from "@/components/admin/system-status-panel";
import { OnlineStudentsPanel } from "@/components/admin/online-students-panel";
import { GrowthStatsPanel } from "@/components/admin/growth-stats-panel";
import { PremiumPromoStatusPanel } from "@/components/admin/premium-promo-status-panel";
import {
  formatDate,
  formatRupiah,
  initials,
} from "@/utils/format";
import { cn } from "@/lib/utils";

// =====================================================
// GAYA PANEL: bersih, lega, ringan (tanpa blur/animasi berat)
// =====================================================

const panelSurface =
  "rounded-3xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,61,41,0.05)] dark:border-slate-800 dark:bg-slate-900";

const insetPanel =
  "rounded-3xl border border-emerald-100 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-950/20";

const rowHover =
  "-mx-2 rounded-2xl px-2 py-2 transition-colors hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30";

type SummaryCard = {
  label: string;
  period: string;
  value: string;
  hint: string;
  icon: typeof Users;
  chip: string;
};

function SummaryCards({ cards }: { cards: SummaryCard[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <section key={card.label} className={`${panelSurface} p-5 sm:p-6`}>
          <div className="flex items-start justify-between gap-3">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${card.chip}`}>
              <card.icon className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              {card.period}
            </span>
          </div>
          <p className="mt-5 text-sm font-medium text-muted-foreground">{card.label}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">{card.value}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{card.hint}</p>
        </section>
      ))}
    </div>
  );
}

// =====================================================
// TYPES
// =====================================================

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
  recentStudents: [],
  recentTransactions: [],
};

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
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

  const summaryCards: SummaryCard[] = [
    {
      label: "Total Siswa Terdaftar",
      period: "Semua waktu",
      value: totalUsers.toLocaleString("id-ID"),
      hint: "Seluruh akun siswa yang terdaftar di GradeUp.",
      icon: Users,
      chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    },
    {
      label: "Siswa Belajar",
      period: "30 hari terakhir",
      value: activeStudents.toLocaleString("id-ID"),
      hint: "Siswa unik yang membuka materi/latihan atau memulai ujian (WIB).",
      icon: GraduationCap,
      chip: "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
    },
    {
      label: "Premium Aktif",
      period: "Sekarang",
      value: data.premiumActive.toLocaleString("id-ID"),
      hint: "Siswa dengan Premium yang masa berlakunya belum habis.",
      icon: Crown,
      chip: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    },
    {
      label: "Pendapatan Premium",
      period: "Bulan ini",
      value: formatRupiah(currentMonthRevenue),
      hint: "Transaksi Production berstatus settlement bulan berjalan.",
      icon: Wallet,
      chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    },
  ];

  const examActivity = data.recentExamActivity;
  const examRow = (activity: RecentExamActivity) => (
    <div key={activity.id} className={`flex items-center gap-3 ${rowHover}`}>
      <Avatar className="h-9 w-9 shrink-0">
        <AvatarFallback>{initials(activity.studentName)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{activity.studentName}</p>
        <p className="truncate text-xs text-muted-foreground">{activity.examTitle}</p>
        <p className="text-[11px] text-muted-foreground">
          Mulai {formatDateTime(activity.startedAt)}
          {activity.status === "in_progress" && activity.expiresAt
            ? `, batas ${formatDateTime(activity.expiresAt)}`
            : ""}
        </p>
      </div>
      <Badge
        variant={activity.status === "in_progress" ? "default" : activity.status === "completed" ? "muted" : "outline"}
        className={activity.status === "expired" ? "shrink-0 border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300" : "shrink-0"}
      >
        {activity.status === "in_progress" ? "Sedang mengerjakan" : activity.status === "completed" ? "Selesai" : "Belum selesai (kedaluwarsa)"}
      </Badge>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 pb-4">
      {/* JUDUL */}
      <header className="flex flex-wrap items-end justify-between gap-4 pt-1">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Dasbor Operasional
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            GradeUp — siswa, ujian, promo, dan kesehatan sistem dalam satu pandangan.
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute h-full w-full rounded-full bg-emerald-400/70 motion-safe:animate-ping" />
              <span className="relative h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {data.generatedAt ? `Diperbarui ${formatDateTime(data.generatedAt)}` : "Waktu pembaruan tidak tersedia"}
            <span aria-hidden="true">·</span>
            <span>otomatis tiap 30 detik saat tab terlihat</span>
          </p>
          {refreshError ? (
            <p className="mt-2 max-w-xl rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Pembaruan terakhir gagal, menampilkan data terakhir yang berhasil dimuat. {refreshError}
            </p>
          ) : null}
        </div>
        <Button
          onClick={() => void loadOverview()}
          disabled={loading || refreshing}
          className="min-h-11 gap-2 rounded-2xl bg-emerald-600 px-4 text-white hover:bg-emerald-700"
        >
          <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          Muat Ulang
        </Button>
      </header>

      {/* KARTU RINGKASAN BESAR */}
      <SummaryCards cards={summaryCards} />

      {/* GRAFIK PERKEMBANGAN + PANEL PERHATIAN */}
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <GrowthStatsPanel />
        </div>
        <div className="min-w-0 space-y-6">
          <OnlineStudentsPanel />
          <section className={`${panelSurface} p-5 sm:p-6`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <ClipboardList className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
                  Sedang Mengerjakan Ujian
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sesi yang masih dalam batas durasi paketnya.
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                Sekarang
              </span>
            </div>
            <p className="mt-5 text-4xl font-bold tracking-tight">
              {data.examStudentsInProgress.toLocaleString("id-ID")}
              <span className="text-lg font-semibold text-muted-foreground"> siswa</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.examSessionsInProgress.toLocaleString("id-ID")} sesi ujian berjalan
              {data.examSessionsInProgress === 0 ? " — belum ada yang mengerjakan saat ini." : "."}
            </p>
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-sm font-semibold">Paket Ujian</p>
              <p className="mt-1 text-2xl font-bold tracking-tight">
                {data.examPackagesPublished.toLocaleString("id-ID")}
                <span className="text-sm font-semibold text-muted-foreground"> terbit</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                dari {data.examPackagesTotal.toLocaleString("id-ID")} paket keseluruhan.
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* AKTIVITAS UJIAN TERBARU: 5 tampil, sisanya dilipat */}
      <Card className={`${panelSurface} overflow-hidden`}>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Aktivitas Ujian Terbaru</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Maksimal 10 sesi terakhir menurut waktu mulai ujian.
            </p>
          </div>
          <Badge variant="outline">10 terakhir</Badge>
        </CardHeader>
        <CardContent className="pt-0">
          {examActivity.length > 0 ? (
            <>
              <div className="space-y-1">{examActivity.slice(0, 5).map(examRow)}</div>
              {examActivity.length > 5 ? (
                <details className="group mt-2">
                  <summary className="cursor-pointer list-none rounded-2xl px-2 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Lihat {examActivity.length - 5} aktivitas berikutnya</span>
                    <span className="hidden group-open:inline">Tutup</span>
                  </summary>
                  <div className="space-y-1">{examActivity.slice(5).map(examRow)}</div>
                </details>
              ) : null}
            </>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Belum ada aktivitas ujian.</p>
          )}
        </CardContent>
      </Card>

      {/* PROMO + PENGINGAT */}
      <PremiumPromoStatusPanel />

      {/* STATUS SISTEM */}
      <SystemStatusPanel />

      {/* REGISTRASI + TRANSAKSI */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className={`${panelSurface} overflow-hidden`}>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Registrasi Terbaru</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-xl">
              <Link to="/admin/users">Semua</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1 pt-0">
            {recentUsers.length > 0 ? (
              recentUsers.map((user) => (
                <div key={user.id} className={`flex items-center gap-3 ${rowHover}`}>
                  <Avatar className="h-9 w-9">
                    <AvatarFallback>{initials(user.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user.joinedAt ? formatDate(user.joinedAt) : "Tanggal tidak tersedia"}
                    </p>
                  </div>
                  <Badge variant={user.plan === "Premium" ? "default" : user.plan === "Premium Dijeda" ? "warning" : "muted"}>
                    {user.plan}
                  </Badge>
                </div>
              ))
            ) : (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Users className="h-7 w-7" />
                </span>
                <p className="mt-3 text-sm font-medium">Belum ada siswa</p>
                <p className="mt-1 text-xs text-muted-foreground">Registrasi siswa akan muncul di sini.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={`${panelSurface} overflow-hidden`}>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Transaksi Terbaru</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-xl">
              <Link to="/admin/transactions">Semua</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1 pt-0">
            {recentTransactions.length > 0 ? (
              recentTransactions.map((transaction) => (
                <div key={transaction.id} className={`flex items-center justify-between gap-3 ${rowHover}`}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{transaction.userName}</p>
                    <p className="text-xs text-muted-foreground">{formatRupiah(transaction.amount)}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {transaction.createdAt ? formatDate(transaction.createdAt) : "Tanggal tidak tersedia"}
                    </p>
                  </div>
                  <PaymentBadge
                    status={
                      transaction.status === "settlement" ? "Berhasil"
                      : transaction.status === "pending" ? "Menunggu"
                      : transaction.status === "refund" ? "Refund"
                      : "Gagal"
                    }
                  />
                </div>
              ))
            ) : (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Wallet className="h-7 w-7" />
                </span>
                <p className="mt-3 text-sm font-medium">Belum ada transaksi Production</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Transaksi Production pengguna akan muncul di sini.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* KETERANGAN STATISTIK */}
      <details className={`${insetPanel} group p-4 sm:p-5`}>
        <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <AlertCircle className="h-4 w-4" />
          </span>
          <span className="text-sm font-medium">Keterangan statistik</span>
          <span className="ml-auto text-xs font-semibold text-emerald-700 group-open:hidden dark:text-emerald-300">Lihat definisi</span>
          <span className="ml-auto hidden text-xs font-semibold text-emerald-700 group-open:inline dark:text-emerald-300">Tutup</span>
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground sm:columns-2 sm:gap-8">
          <li><strong>Pendapatan Premium:</strong> hanya transaksi Duitku Production berstatus settlement bulan berjalan; Sandbox tidak dihitung.</li>
          <li><strong>Siswa Belajar:</strong> siswa unik yang membuka materi/latihan atau memulai ujian dalam 30 hari kalender WIB termasuk hari ini.</li>
          <li><strong>Premium Aktif:</strong> siswa yang masa Premiumnya belum habis saat data dibuat.</li>
          <li><strong>Sedang Mengerjakan Ujian:</strong> sesi yang masih dalam batas durasi paketnya; sesi kedaluwarsa tidak dihitung.</li>
          <li><strong>Aktivitas ujian:</strong> waktu yang tampil adalah waktu mulai sesi, maksimal 10 sesi terakhir.</li>
          <li><strong>Paket ujian:</strong> angka terbit hanya paket berstatus terbit, dari total seluruh paket.</li>
          <li><strong>Perkembangan Harian:</strong> memakai tanggal WIB; online hari ini adalah siswa unik yang aktif hari itu.</li>
          <li>Data diperbarui otomatis tiap 30 detik saat tab terlihat.</li>
        </ul>
      </details>
    </div>
  );
}
