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
  GraduationCap,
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
// =====================================================

interface TrendPoint {
  date: string;
  registrations: number;
  activities: number;
}

interface AdminAnalytics {
  generated_at: string;
  students_total: number;
  students_new_7d: number;
  students_new_30d: number;
  students_active_7d: number;
  students_active_30d: number;
  lessons_completed_total: number;
  lessons_completed_30d: number;
  exams_taken_total: number;
  exams_taken_30d: number;
  exam_avg_score: number | null;
  exam_answered_count: number;
  premium_active: number;
  free_students: number;
  revenue_success_total: number;
  revenue_success_30d: number;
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
    students_new_7d: num(raw.students_new_7d),
    students_new_30d: num(raw.students_new_30d),
    students_active_7d: num(raw.students_active_7d),
    students_active_30d: num(raw.students_active_30d),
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
    free_students: num(raw.free_students),
    revenue_success_total: num(raw.revenue_success_total),
    revenue_success_30d: num(raw.revenue_success_30d),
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
    (point) => point.registrations > 0 || point.activities > 0
  );

  const planData = [
    { name: "Gratis", jumlah: data.free_students },
    { name: "Premium aktif", jumlah: data.premium_active },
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

      {/* SISWA */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Siswa"
          value={data.students_total.toLocaleString("id-ID")}
          icon={Users}
          hint={`+${data.students_new_30d.toLocaleString("id-ID")} dalam 30 hari`}
        />
        <StatCard
          label="Siswa Baru 7 Hari"
          value={data.students_new_7d.toLocaleString("id-ID")}
          icon={UserPlus}
          hint={`${data.students_new_30d.toLocaleString("id-ID")} dalam 30 hari`}
        />
        <StatCard
          label="Siswa Aktif 7 Hari"
          value={data.students_active_7d.toLocaleString("id-ID")}
          icon={GraduationCap}
          hint={`${data.students_active_30d.toLocaleString("id-ID")} aktif dalam 30 hari`}
        />
        <StatCard
          label="Premium Aktif"
          value={data.premium_active.toLocaleString("id-ID")}
          icon={Crown}
          hint={`${data.free_students.toLocaleString("id-ID")} siswa Gratis`}
        />
      </div>

      {/* BELAJAR & PENDAPATAN */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Materi Selesai"
          value={data.lessons_completed_total.toLocaleString("id-ID")}
          icon={BookOpenCheck}
          hint={`${data.lessons_completed_30d.toLocaleString("id-ID")} dalam 30 hari`}
        />
        <StatCard
          label="Ujian Dikerjakan"
          value={data.exams_taken_total.toLocaleString("id-ID")}
          icon={ClipboardList}
          hint={`${data.exams_taken_30d.toLocaleString("id-ID")} dalam 30 hari`}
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
          label="Pendapatan Berhasil"
          value={formatRupiah(data.revenue_success_total)}
          icon={Wallet}
          hint={`${formatRupiah(data.revenue_success_30d)} dalam 30 hari · ${data.payments_success_count.toLocaleString("id-ID")} transaksi sukses`}
        />
      </div>

      {/* TREN 30 HARI */}
      <ChartCard
        title="Tren 30 Hari Terakhir"
        description="Pendaftaran siswa baru dan aktivitas belajar (materi selesai + ujian dikerjakan) per hari."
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
                dataKey="activities"
                name="Aktivitas belajar"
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
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Belum ada pendaftaran atau aktivitas belajar dalam 30 hari
            terakhir.
          </div>
        )}
      </ChartCard>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* DISTRIBUSI PAKET */}
        <ChartCard
          title="Distribusi Paket Siswa"
          description="Siswa Gratis dibandingkan Premium yang masih aktif."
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
              . Rata-rata skor hanya dari ujian yang benar-benar
              dijawab.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
