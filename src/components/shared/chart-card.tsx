import { useEffect, useState, type ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function ChartCard({
  title,
  description,
  action,
  children,
  className,
  height = 280,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  height?: number;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-2">
        <div className="space-y-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent>
        <div style={{ height }} className="w-full">
          {children}
        </div>
      </CardContent>
    </Card>
  );
}

/** Gaya umum untuk Tooltip Recharts agar mengikuti tema. */
export const chartTooltipStyle = {
  contentStyle: {
    background: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 14,
    boxShadow: "0 16px 36px -16px rgba(6,78,59,0.35)",
    fontSize: 12,
    padding: "10px 12px",
    color: "hsl(var(--foreground))",
  },
  labelStyle: { fontWeight: 700, color: "hsl(var(--foreground))" },
  cursor: {
    fill: "hsl(var(--muted))",
    opacity: 0.45,
    stroke: "hsl(var(--border))",
    strokeDasharray: "4 4",
  },
} as const;

export const axisProps = {
  tick: { fill: "hsl(var(--muted-foreground))", fontSize: 11 },
  axisLine: false,
  tickLine: false,
  tickMargin: 8,
} as const;

/** Grid horizontal halus yang sama untuk semua grafik GradeUp. */
export const chartGridProps = {
  strokeDasharray: "4 6",
  vertical: false,
  stroke: "hsl(var(--border))",
  strokeOpacity: 0.55,
} as const;

/**
 * True bila viewport sempit (HP). Dipakai memilih label sumbu miring
 * agar nama kategori panjang tidak terpotong/bertindih di layar kecil.
 */
export function useNarrowChart(maxWidth = 640): boolean {
  const [narrow, setNarrow] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia(`(max-width: ${maxWidth}px)`).matches
  );

  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const onChange = (event: MediaQueryListEvent) => setNarrow(event.matches);
    setNarrow(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [maxWidth]);

  return narrow;
}

const SHORT_AXIS_LABELS: Record<string, string> = {
  "Bahasa Indonesia": "B. Indonesia",
  "Bahasa Inggris": "B. Inggris",
  "Pendidikan Pancasila": "Pancasila",
  "Pendidikan Agama Islam": "PAI",
  "Ilmu Pengetahuan Alam": "IPA",
  "Ilmu Pengetahuan Sosial": "IPS",
  "Seni Budaya": "Seni Budaya",
  "Pendidikan Jasmani": "PJOK",
};

/** Pendekkan label sumbu yang dikenal panjang; sisanya dibatasi 14 karakter. */
export function shortenAxisLabel(value: unknown): string {
  const label = String(value ?? "");
  const short = SHORT_AXIS_LABELS[label];
  if (short) return short;
  return label.length > 14 ? `${label.slice(0, 13)}…` : label;
}

/**
 * Props sumbu kategori yang aman di HP: label dimiringkan -35 derajat,
 * rata kanan, ruang bawah dicadangkan (height), semua tick ditampilkan
 * (interval 0) dan tepi kiri/kanan diberi padding agar label pertama
 * dan terakhir tidak terpotong oleh tepi kartu (overflow-hidden).
 * Sebar SETELAH axisProps: <XAxis {...axisProps} {...categoryAxisProps(narrow)} />
 */
export function categoryAxisProps(narrow: boolean) {
  return narrow
    ? {
        interval: 0 as const,
        height: 56,
        tickMargin: 4,
        padding: { left: 12, right: 12 },
        tick: {
          fill: "hsl(var(--muted-foreground))",
          fontSize: 11,
          angle: -35,
          textAnchor: "end" as const,
        },
        tickFormatter: shortenAxisLabel,
      }
    : {
        interval: "preserveStartEnd" as const,
        minTickGap: 18,
        padding: { left: 8, right: 8 },
        tickFormatter: shortenAxisLabel,
      };
}
