import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  value: string;
  helper: string;
  icon: LucideIcon;
  tone?: "primary" | "success" | "warning" | "accent";
};

const tones = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/15 text-amber-700 dark:text-amber-300",
  accent: "bg-accent/15 text-amber-700 dark:text-amber-300"
};

export function StatCard({ label, value, helper, icon: Icon, tone = "primary" }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
        </div>
        <span className={cn("flex size-11 items-center justify-center rounded-2xl", tones[tone])}>
          <Icon className="size-5" />
        </span>
      </div>
      <p className="mt-4 text-xs font-medium text-muted-foreground">{helper}</p>
    </div>
  );
}
