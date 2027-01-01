import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  trend?: { value: string; positive: boolean };
  hint?: string;
  period?: string;
  tone?: "gold" | "orange" | "violet" | "blue" | "emerald";
}

export function StatCard({ label, value, icon: Icon, trend, hint, period, tone }: StatCardProps) {
  return (
    <Card className="gu-ops-card bg-white p-4 dark:bg-slate-900 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={cn("gu-icon-chip", tone && `gu-chip-${tone}`)}>
            <Icon className="h-5 w-5" />
          </span>
          <p className="min-w-0 text-[11px] font-bold uppercase leading-snug tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        </div>
        {period && <span className="shrink-0 text-[11px] font-semibold text-slate-400">{period}</span>}
      </div>
      <p className="gu-metric-value mt-3 break-words">{value}</p>
      {(trend || hint) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs leading-relaxed">
          {trend && (
            <span className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-bold", trend.positive ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300")}>
              {trend.positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {trend.value}
            </span>
          )}
          {hint && <span className="text-muted-foreground">{hint}</span>}
        </div>
      )}
    </Card>
  );
}
