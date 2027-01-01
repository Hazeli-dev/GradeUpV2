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
}

export function StatCard({ label, value, icon: Icon, trend, hint, period }: StatCardProps) {
  return (
    <Card className="group min-h-[8.5rem] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-[0_18px_36px_-24px_rgba(15,118,110,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="gu-icon-chip transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
            <Icon className="h-5 w-5" />
          </span>
          <p className="min-w-0 text-sm font-bold leading-snug text-slate-700 dark:text-slate-200">{label}</p>
        </div>
        {period && <span className="gu-period-pill shrink-0">{period}</span>}
      </div>
      <p className="gu-metric-value mt-5 break-words">{value}</p>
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
