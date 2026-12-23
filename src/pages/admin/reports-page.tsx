import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BookOpenCheck,
  ClipboardList,
  Crown,
  Gift,
  GraduationCap,
  Radio,
  Wifi,
  RefreshCw,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  ChartCard,
  axisProps,
  categoryAxisProps,
  chartTooltipStyle,
  useNarrowChart,
} from "@/components/shared/chart-card";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { formatRupiah } from "@/utils/format";
import { CHART_COLORS } from "@/constants";

// =====================================================
// LAPORAN & ANALITIK ADMIN
// Seluruh angka dihitung di server lewat RPC
// get_admin_analytics() (satu panggilan, admin-only).
// Halaman ini tidak menarik baris mentah ke browser.
// Definisi sama dengan Overview Admin: hari kalender
// WIB, siswa belajar = membuka/menyelesaikan materi
// atau latihan atau memulai ujian, pendapatan hanya
// transaksi Duitku Production settlement.
// =====================================================

interface TrendPoint {
  date: string;
  registrations: number;
  learning_students: number;
  online: number | null;
  activities: number;
}

interface AdminAnalytics {
  generated_at: string;
  students_total: number;
  registrations_today: number;
  students_new_7d: number;
  students_new_30d: number;
  students_learning_today: number;
  students_active_7d: number;
  students_active_30d: number;
  online_today: number | null;
  online_60m: number;
  promo100_claimed: number;
  promo100_quota: number;
  promo100_enabled: boolean;
  lessons_completed_total: number;
  lessons_completed_30d: number;
  exams_taken_total: number;
  exams_taken_30d: number;
  exam_avg_score: number | null;
  exam_answered_count: number;
  premium_active: number;
  // Premium Dijeda: is_premium tanpa premium_until (30 hari
  // mulai login pertama), BUKAN Gratis.
  premium_paused: number;
  free_students: number;
  revenue_success_total: number;
  revenue_success_30d: number;
  revenue_current_month: number;
  payments_success_count: number;
  courses_published: number;
  courses_total: number;
  exam_packages_published: number;
  exam_packages_total: number;
  trend_30d: TrendPoint[];
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalize(raw: Record<string, unknown>): AdminAnalytics {
  const trend = Array.isArray(raw.trend_30d) ? raw.trend_30d : [];

  return {
    generated_at: String(raw.generated_at ?? ""),
    students_total: num(raw.students_total),
    registrations_today: num(raw.registrations_today),
    students_new_7d: num(raw.students_new_7d),
    students_new_30d: num(raw.students_new_30d),
    students_learning_today: num(raw.students_learning_today),
    students_active_7d: num(raw.students_active_7d),
    students_active_30d: num(raw.students_active_30d),
    online_today:
      raw.online_today === null || raw.online_today === undefined
        ? null
        : num(raw.online_today),
    online_60m: num(raw.online_60m),
    promo100_claimed: num(raw.promo100_claimed),
    promo100_quota: num(raw.promo100_quota),
    promo100_enabled: raw.promo100_enabled === true,
    lessons_completed_total: num(raw.lessons_completed_total),
    lessons_completed_30d: num(raw.lessons_completed_30d),
    exams_taken_total: num(raw.exams_taken_total),
    exams_taken_30d: num(raw.exams_taken_30d),
    exam_avg_score:
      raw.exam_avg_score === null || raw.exam_avg_score === undefined
        ? null
        : num(raw.exam_avg_score),
    exam_answered_count: num(raw.exam_answered_count),
    premium_active: num(raw.premium_active),
    premium_paused: num(raw.premium_paused),
    free_students: num(raw.free_students),
    revenue_success_total: num(raw.revenue_success_total),
    revenue_success_30d: num(raw.revenue_success_30d),
    revenue_current_month: num(raw.revenue_current_month),
    payments_success_count: num(raw.payments_success_count),
    courses_published: num(raw.courses_published),
    courses_total: num(raw.courses_total),
    exam_packages_published: num(raw.exam_packages_published),
    exam_packages_total: num(raw.exam_packages_total),
    trend_30d: trend.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      return {
        date: String(item.date ?? ""),
        registrations: num(item.registrations),
        learning_students: num(item.learning_students),
        online:
          item.online === null || item.online === undefined
            ? null
            : num(item.online),
        activities: num(item.activities),
      };
    }),
  };
}

function formatDayLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export default function AdminReportsPage() {
  const narrowChart = useNarrowChart();
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnavailable(false);

    const { data: result, error: rpcError } = await supabase.rpc(
      "get_admin_analytics"
    );

    if (rpcError) {
      const message = rpcError.message || "";
      // RPC belum diterapkan di database: tampilkan keterangan
      // jujur, bukan angka karangan.
      if (
        rpcError.code === "PGRST202" ||
        /get_admin_analytics/i.test(message)
      ) {
        setUnavailable(true);
      } else {
        setError(`Gagal memuat analitik: ${message}`);
      }
      setData(null);
    } else if (result && typeof result === "object") {
      setData(normalize(result as Record<string, unknown>));
    } else {
      setError("Data analitik tidak diterima dari server.");
      setData(null);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return <PageSkeleton />;
  }

  if (unavailable) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Laporan & Analitik"
          description="Pertumbuhan siswa, aktivitas belajar, dan pendapatan GradeUp."
        />
        <EmptyState
          title="Analitik belum tersedia di database"
          description="Fungsi get_admin_analytics belum diterapkan. Setelah SQL admin kelompok 1 dijalankan, halaman ini menampilkan angka nyata dari server."
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error ?? "Gagal memuat analitik."}
        onRetry={loadAnalytics}
      />
    );
  }

  const trendData = data.trend_30d.map((point) => ({
    ...point,
    label: formatDayLabel(point.date),
  }));
  const hasTrend = trendData.some(
    (point) => point.registrations > 0 ||
      point.learning_students > 0 ||
      (point.online ?? 0) > 0
  );

  const planData = [
    { name: "Gratis", jumlah: data.free_students },
    { name: "Premium aktif", jumlah: data.premium_active },
    { name: "Premium Dijeda", jumlah: data.premium_paused },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan & Analitik"
        description="Pertumbuhan siswa, aktivitas belajar, dan pendapatan GradeUp — dihitung langsung di server."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={loadAnalytics}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </Button>
        }
      />

      {/* SISWA: angka yang sama dengan Overview Admin */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Siswa"
          value={data.students_total.toLocaleString("id-ID")}
          icon={Users}
          hint={`+${data.students_new_30d.toLocaleString("id-ID")} dalam 30 hari terakhir`}
        />
        <StatCard
          label="Pendaftar Baru Hari Ini"
          value={data.registrations_today.toLocaleString("id-ID")}
          icon={UserPlus}
          hint={`${data.students_new_7d.toLocaleString("id-ID")} dalam 7 hari · ${data.students_new_30d.toLocaleString("id-ID")} dalam 30 hari terakhir`}
        />
        <StatCard
          label="Siswa Belajar Hari Ini"
          value={data.students_learning_today.toLocaleString("id-ID")}
          icon={GraduationCap}
          hint={`${data.students_active_7d.toLocaleString("id-ID")} siswa unik 7 hari · ${data.students_active_30d.toLocaleString("id-ID")} dalam 30 hari terakhir`}
        />
        <StatCard
          label="Premium Aktif"
          value={data.premium_active.toLocaleString("id-ID")}
          icon={Crown}
          hint={`${data.free_students.toLocaleString("id-ID")} siswa Gratis · ${data.premium_paused.toLocaleString("id-ID")} Premium Dijeda`}
        />
      </div>

      {/* ONLINE, PROMO, PENDAPATAN: sumber sama dengan Overview */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Online Hari Ini"
          value={
            data.online_today === null
              ? "-"
              : data.online_today.toLocaleString("id-ID")
          }
          icon={Wifi}
          hint="Siswa unik tercatat online seharian (WIB)"
        />
        <StatCard
          label="Aktif 1 Jam Terakhir"
          value={data.online_60m.toLocaleString("id-ID")}
          icon={Radio}
          hint="Terakhir membuka GradeUp dalam 1 jam ini"
        />
        <StatCard
          label="Promo 100 Pertama"
          value={`${data.promo100_claimed.toLocaleString("id-ID")} dari ${data.promo100_quota.toLocaleString("id-ID")}`}
          icon={Gift}
          hint={
            data.promo100_enabled
              ? `Terpakai · sisa ${Math.max(data.promo100_quota - data.promo100_claimed, 0).toLocaleString("id-ID")} kuota`
              : "Promo sedang nonaktif"
          }
        />
        <StatCard
          label="Pendapatan Production"
          value={formatRupiah(data.revenue_current_month)}
          icon={Wallet}
          hint={`Bulan ini (WIB) · total ${formatRupiah(data.revenue_success_total)} dari ${data.payments_success_count.toLocaleString("id-ID")} transaksi settlement`}
        />
      </div>

      {/* BELAJAR */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Materi Selesai"
          value={data.lessons_completed_total.toLocaleString("id-ID")}
          icon={BookOpenCheck}
          hint={`${data.lessons_completed_30d.toLocaleString("id-ID")} dalam 30 hari terakhir`}
        />
        <StatCard
          label="Sesi Ujian Dimulai"
          value={data.exams_taken_total.toLocaleString("id-ID")}
          icon={ClipboardList}
          hint={`${data.exams_taken_30d.toLocaleString("id-ID")} sesi dalam 30 hari terakhir`}
        />
        <StatCard
          label="Rata-rata Skor Ujian"
          value={
            data.exam_avg_score === null
              ? "-"
              : data.exam_avg_score.toLocaleString("id-ID")
          }
          icon={ClipboardList}
          hint={`Dari ${data.exam_answered_count.toLocaleString("id-ID")} ujian yang dijawab`}
        />
        <StatCard
          label="Pendapatan 30 Hari"
          value={formatRupiah(data.revenue_success_30d)}
          icon={Wallet}
          hint="Transaksi Production settlement, 30 hari terakhir"
        />
      </div>

      {/* TREN 30 HARI */}
      <ChartCard
        title="Tren 30 Hari Terakhir"
        description="Pendaftar baru, siswa belajar (unik), dan online tercatat per hari (WIB) — sama dengan tren Perkembangan Harian di Overview."
      >
        {hasTrend ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={trendData}
              margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="hsl(var(--border))"
              />
              <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={narrowChart ? 40 : 24} padding={{ left: 10, right: 10 }} />
              <YAxis {...axisProps} allowDecimals={false} width={40} />
              <Tooltip {...chartTooltipStyle} />
              <Legend />
              <Area
                type="monotone"
                dataKey="learning_students"
                name="Siswa belajar"
                stroke={CHART_COLORS.primary}
                fill={CHART_COLORS.primary}
                fillOpacity={0.18}
              />
              <Area
                type="monotone"
                dataKey="registrations"
                name="Pendaftaran baru"
                stroke={CHART_COLORS.accent}
                fill={CHART_COLORS.accent}
                fillOpacity={0.25}
              />
              <Area
                type="monotone"
                dataKey="online"
                name="Online tercatat"
                stroke="#0EA5E9"
                fill="#0EA5E9"
                fillOpacity={0.12}
                connectNulls={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Belum ada pendaftaran, siswa belajar, atau online tercatat dalam 30 hari
            terakhir.
          </div>
        )}
      </ChartCard>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* DISTRIBUSI PAKET */}
        <ChartCard
          title="Distribusi Paket Siswa"
          description="Siswa Gratis, Premium yang masih aktif, dan Premium Dijeda (30 hari mulai login pertama)."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={planData}
              margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="hsl(var(--border))"
              />
              <XAxis dataKey="name" {...axisProps} {...categoryAxisProps(narrowChart)} />
              <YAxis {...axisProps} allowDecimals={false} width={40} />
              <Tooltip {...chartTooltipStyle} />
              <Bar
                dataKey="jumlah"
                name="Siswa"
                fill={CHART_COLORS.primary}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* KONTEN TERBIT */}
        <Card>
          <CardHeader>
            <CardTitle>Konten Terbit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">
                Kursus Published
              </span>
              <strong className="tabular-nums">
                {data.courses_published.toLocaleString("id-ID")} dari{" "}
                {data.courses_total.toLocaleString("id-ID")} kursus
              </strong>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">
                Paket ujian Published
              </span>
              <strong className="tabular-nums">
                {data.exam_packages_published.toLocaleString("id-ID")} dari{" "}
                {data.exam_packages_total.toLocaleString("id-ID")} paket
              </strong>
            </div>
            <p className="border-t pt-3 text-xs text-muted-foreground">
              Angka dihitung di server saat halaman dibuka
              {data.generated_at
                ? ` (${new Date(data.generated_at).toLocaleString("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Jakarta",
                  })} WIB)`
                : ""}
              . Definisi sama dengan Overview Admin: hari
              kalender WIB (7/30 hari termasuk hari ini), siswa
              belajar adalah siswa unik yang
              membuka/menyelesaikan materi atau latihan atau
              memulai ujian, pendapatan hanya transaksi Duitku
              Production berstatus settlement (Sandbox tidak
              dihitung). Rata-rata skor hanya dari ujian yang
              benar-benar dijawab.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
