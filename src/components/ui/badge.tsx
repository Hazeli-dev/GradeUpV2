
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  [
    "inline-flex items-center justify-center gap-1.5",
    "rounded-full px-2.5 py-1",
    "text-[11px] font-semibold leading-none tracking-[0.01em]",
    "whitespace-nowrap align-middle",
    "border border-transparent",
    "transition-colors duration-200",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "bg-emerald-100 text-emerald-900 border-emerald-300/70 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-700/60",

        solid:
          "bg-primary text-primary-foreground",

        outline:
          "border-border bg-transparent text-slate-700 dark:text-slate-200",

        success:
          "border-emerald-300/70 bg-emerald-50 text-emerald-800 " +
          "dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300",

        warning:
          "border-amber-300/70 bg-amber-50 text-amber-800 " +
          "dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300",

        danger:
          "border-red-300/70 bg-red-50 text-red-800 " +
          "dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300",

        muted:
          "border-border/70 bg-muted text-slate-700 dark:text-slate-200",
      },
    },

    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
