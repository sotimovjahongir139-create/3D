import { STAGE_META } from "@/lib/stageMeta";

const TONE_CLASSES: Record<string, string> = {
  yellow: "bg-yellow/15 text-soft-yellow ring-yellow/30",
  orange: "bg-orange/15 text-soft-orange ring-orange/30",
  blue: "bg-blue/15 text-soft-blue ring-blue/30",
  teal: "bg-teal/15 text-soft-teal ring-teal/30",
  green: "bg-green/15 text-soft-green ring-green/30",
};

export function StageBadge({ stage }: { stage: string }) {
  const meta = STAGE_META[stage];
  if (!meta) return null;
  const Icon = meta.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONE_CLASSES[meta.tone]}`}>
      <Icon size={12} />
      {meta.label}
    </span>
  );
}
