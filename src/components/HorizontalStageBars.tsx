import { STAGE_META } from "@/lib/stageMeta";

const BAR_CLASSES: Record<string, string> = {
  yellow: "bg-yellow",
  orange: "bg-orange",
  blue: "bg-blue",
  teal: "bg-teal",
  green: "bg-green",
};

export function HorizontalStageBars({ counts }: { counts: Record<string, number> }) {
  const stages = Object.keys(STAGE_META).filter((s) => s in counts);
  const max = Math.max(1, ...stages.map((s) => counts[s] ?? 0));

  return (
    <div className="panel p-5">
      <h3 className="font-display font-bold text-ink mb-5">Bosqichlar bo&apos;yicha bandlar</h3>
      <div className="space-y-5">
        {stages.map((stage) => {
          const meta = STAGE_META[stage];
          const Icon = meta.icon;
          const count = counts[stage] ?? 0;
          const pct = Math.round((count / max) * 100);
          return (
            <div key={stage} className="flex items-center gap-3">
              <span className="icon-tile h-8 w-8">
                <Icon size={16} className="icon-glow" />
              </span>
              <div className="flex-1">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-muted">{meta.label}</span>
                  <span className="font-semibold text-ink">{count}</span>
                </div>
                <div className="h-2.5 rounded-full bg-line/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${BAR_CLASSES[meta.tone]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
