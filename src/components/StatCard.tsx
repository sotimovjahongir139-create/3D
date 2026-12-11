import type { LucideIcon } from "lucide-react";

// Card layout: icon on the left, value (title) to the right, label below it.
// Icons share one accent style (cyan outline + glow) instead of per-stage hues;
// `tone` stays in the props so callers don't change.
export function StatCard({
  label,
  value,
  icon: Icon,
  hero,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone?: "yellow" | "orange" | "blue" | "teal" | "green" | "red";
  hero?: boolean;
}) {
  return (
    <div
      className={`panel panel-hover flex items-center gap-3 p-3.5 sm:p-4 ${
        hero ? "border-cyan/50 bg-gradient-to-br from-primary/25 to-card" : ""
      }`}
    >
      <span className="icon-tile h-10 w-10 sm:h-11 sm:w-11">
        <Icon size={20} className="icon-glow" />
      </span>
      <div className="min-w-0">
        <div className="font-display text-xl sm:text-2xl font-bold leading-tight text-ink">{value}</div>
        <div className="mt-0.5 text-xs sm:text-sm text-muted truncate">{label}</div>
      </div>
    </div>
  );
}
