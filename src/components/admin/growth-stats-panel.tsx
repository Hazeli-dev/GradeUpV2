import { useCallback, useEffect, useRef, useState } from "react";
import {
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
  TrendingUp,
  UserPlus,
  Wifi,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartCard,
  axisProps,
  categoryAxisProps,
  chartTooltipStyle,
  useNarrowChart,
} from "@/components/shared/chart-card";
import { CHART_COLORS } from "@/constants";

/**
 * Rekap perkembangan harian di Overview Admin.
 *
 * Angka hari ini yang jelas terbaca: siswa unik tercatat
 * online seharian, pendaftar baru, siswa yang benar-benar
 * belajar (membuka/menyelesaikan materi/latihan atau memulai
 * ujian), dan siswa yang memulai ujian. Masing-masing
 * dibandingkan kemarin dan 7 hari terakhir, plus tren 14 hari.
 *
 * Hemat: online harian adalah agregat satu baris per hari di
 * database (tanpa riwayat per siswa); metrik lain dihitung
 * server dari tabel yang sudah ada. Satu RPC kecil tiap
 * 60 detik, hanya saat tab admin terlihat.
 *
 * Label jujur: pencatatan online harian baru dimulai saat
 * fitur ini dipasang; hari sebelumnya tampil kosong (bukan
 * nol). "7 hari" untuk online adalah jumlah hitungan unik
 * per hari, jadi siswa yang online di beberapa hari
 * terhitung di tiap harinya.
 */

type DayStats = {
  day: string;
  label: string;
  online: number | null;
  registrations: number;
  learning: number;
  examStudents: number;
};

type GrowthData = {
  recordingSince: string | null;
  today: DayStats | null;
  yesterday: DayStats | null;
  last7OnlineDailySum: number;
  last7OnlineDaysRecorded: number;
  last7Registrations: number;
  last7LearningUnique: number;
  last7ExamUnique: number;
  totalStudents: number | null;
  registrationsThisMonth: number | null;
  days: DayStats[];
};

const emptyData: GrowthData = {
  recordingSince: null,
  today: null,
  yesterday: null,
  last7OnlineDailySum: 0,
  last7OnlineDaysRecorded: 0,
  last7Registrations: 0,
  last7LearningUnique: 0,
  last7ExamUnique: 0,
  totalStudents: null,
  registrationsThisMonth: null,
  days: [],
};

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function dayLabel(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  if (Number.isNaN(date.getTime())) return day;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

function normalizeDay(raw: unknown): DayStats | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const day = String(item.day ?? "");
  return {
    day,
    label: dayLabel(day),
    online:
      item.online === null || item.online === undefined
        ? null
        : num(item.online),
    registrations: num(item.registrations),
    learning: num(item.learning),
    examStudents: num(item.exam_students),
  };
}

function normalize(raw: Record<string, unknown>): GrowthData {
  const last7 = (raw.last7 ?? {}) as Record<string, unknown>;
  const totals = (raw.totals ?? {}) as Record<string, unknown>;
  const days = Array.isArray(raw.days) ? raw.days : [];
  return {
    recordingSince:
      typeof raw.recording_since === "string" &&
      raw.recording_since
        ? raw.recording_since
        : null,
    today: normalizeDay(raw.today),
    yesterday: normalizeDay(raw.yesterday),
    last7OnlineDailySum: num(last7.online_daily_sum),
    last7OnlineDaysRecorded: num(last7.online_days_recorded),
    last7Registrations: num(last7.registrations),
    last7LearningUnique: num(last7.learning_unique),
    last7ExamUnique: num(last7.exam_unique),
    totalStudents:
      totals.total_students === null ||
      totals.total_students === undefined
        ? null
        : num(totals.total_students),
    registrationsThisMonth:
      totals.registrations_this_month === null ||
      totals.registrations_this_month === undefined
        ? null
        : num(totals.registrations_this_month),
    days: days
      .map(normalizeDay)
      .filter((day): day is DayStats => day !== null),
  };
}

function deltaLabel(
  today: number | null,
  yesterday: number | null,
): string {
  if (today === null || yesterday === null) {
    return "kemarin belum ada data";
  }
  const diff = today - yesterday;
  if (diff > 0) return `naik ${diff} dari kemarin (${yesterday})`;
  if (diff < 0) {
    return `turun ${Math.abs(diff)} dari kemarin (${yesterday})`;
  }
  return `sama dengan kemarin (${yesterday})`;
}

function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  hint,
}: {
  icon: typeof Wifi;
  label: string;
  value: string;
  sub?: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-emerald-200/60 bg-emerald-50/40 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="h-4 w-4 text-teal-700 dark:text-emerald-300" />
        {label}
      </p>
      <p className="mt-1 text-3xl font-bold tracking-tight">
        {value}
      </p>
      {sub ? (
        <p className="mt-1 text-sm font-semibold text-teal-800 dark:text-emerald-200">
          {sub}
        </p>
      ) : null}
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

export function GrowthStatsPanel() {
  const narrowChart = useNarrowChart();
  const [data, setData] = useState<GrowthData>(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const load = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data: result, error: rpcError } =
        await supabase.rpc("get_admin_growth_stats", {
          p_days: 14,
        });
      if (rpcError) {
        const message = rpcError.message || "";
        setError(
          rpcError.code === "PGRST202" ||
            /get_admin_growth_stats/i.test(message)
            ? "Rekap perkembangan belum tersedia di database. Fungsi get_admin_growth_stats belum diterapkan."
            : `Gagal memuat rekap perkembangan: ${message}`,
        );
      } else if (result && typeof result === "object") {
        setData(normalize(result as Record<string, unknown>));
        setError(null);
      } else {
        setError("Data rekap perkembangan tidak diterima dari server.");
      }
    } catch (err) {
      setError(
        `Gagal memuat rekap perkembangan: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      inFlightRef.current = false;
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    document.addEventListener(
      "visibilitychange",
      onVisibilityChange,
    );
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange,
      );
    };
  }, [load]);

  const today = data.today;
  const yesterday = data.yesterday;
  const fmt = (value: number | null | undefined) =>
    value === null || value === undefined
      ? "—"
      : value.toLocaleString("id-ID");

  return (
    <Card className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/85">
      <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-emerald-200/50 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-slate-800/40">
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-teal-700 dark:text-emerald-300" />
          Perkembangan Harian
        </CardTitle>
        <Badge variant="outline">Hari ini (WIB)</Badge>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {error ? (
          <p className="rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
            {error}
            {data.days.length > 0
              ? " Menampilkan data terakhir yang berhasil dimuat."
              : ""}
          </p>
        ) : null}

        {!loaded ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Memuat rekap perkembangan…
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                icon={Wifi}
                label="Online hari ini"
                value={fmt(today?.online)}
                hint={`Siswa unik tercatat online seharian, ${deltaLabel(today?.online ?? null, yesterday?.online ?? null)}. Jumlah per hari 7 hari terakhir: ${fmt(data.last7OnlineDailySum)} (${data.last7OnlineDaysRecorded} hari tercatat).`}
              />
              <MetricCard
                icon={UserPlus}
                label="Pendaftar baru hari ini"
                value={fmt(today?.registrations)}
                sub={`Total semua siswa terdaftar: ${fmt(data.totalStudents)}`}
                hint={`Angka besar di atas hanya hari ini, bukan total keseluruhan; ${deltaLabel(today?.registrations ?? null, yesterday?.registrations ?? null)}. Bulan ini: ${fmt(data.registrationsThisMonth)} pendaftar. 7 hari terakhir: ${fmt(data.last7Registrations)}.`}
              />
              <MetricCard
                icon={BookOpenCheck}
                label="Siswa belajar hari ini"
                value={fmt(today?.learning)}
                hint={`Membuka/menyelesaikan materi atau latihan, atau memulai ujian; ${deltaLabel(today?.learning ?? null, yesterday?.learning ?? null)}. Siswa unik 7 hari terakhir: ${fmt(data.last7LearningUnique)}.`}
              />
              <MetricCard
                icon={ClipboardList}
                label="Mengerjakan ujian hari ini"
                value={fmt(today?.examStudents)}
                hint={`Siswa unik yang memulai sesi ujian, ${deltaLabel(today?.examStudents ?? null, yesterday?.examStudents ?? null)}. Siswa unik 7 hari terakhir: ${fmt(data.last7ExamUnique)}.`}
              />
            </div>

            <ChartCard
              title="Tren 14 Hari Terakhir"
              description="Online tercatat, pendaftar baru, dan siswa belajar per hari (WIB)"
              className="border-emerald-200/60 shadow-none dark:border-emerald-900/40"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.days}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(var(--border))"
                  />
                  <XAxis
                    dataKey="label"
                    {...axisProps}
                    {...categoryAxisProps(narrowChart)}
                  />
                  <YAxis
                    {...axisProps}
                    width={40}
                    allowDecimals={false}
                  />
                  <Tooltip
                    {...chartTooltipStyle}
                    formatter={(value, name) => [
                      value === null || value === undefined
                        ? "belum dicatat"
                        : Number(value).toLocaleString("id-ID"),
                      name,
                    ]}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: 11 }}
                  />
                  <Bar
                    dataKey="online"
                    name="Online tercatat"
                    fill={CHART_COLORS.primary}
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="registrations"
                    name="Pendaftar baru"
                    fill="#F59E0B"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="learning"
                    name="Siswa belajar"
                    fill={CHART_COLORS.secondary}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <p className="text-xs leading-relaxed text-muted-foreground">
              {data.recordingSince
                ? `Pencatatan online harian dimulai ${dayLabel(data.recordingSince)}; angka hari pertama dihitung dari siswa yang daftar, belajar, atau tercatat online hari itu, dan hari sebelumnya kosong karena belum dicatat, bukan berarti tidak ada yang online. `
                : ""}
              Online harian dihitung dari sinyal aktivitas pertama
              tiap siswa pada hari itu dan disimpan sebagai satu
              angka agregat per hari, tanpa riwayat per siswa.
              Diperbarui otomatis tiap 60 detik saat tab ini
              terlihat.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
