// Translucent fill + bright text of the same hue (soft-* is tuned per theme
// so the text stays >= 4.5:1 on both the light and the dark navy surface).
const TONE_CLASSES: Record<string, string> = {
  overdue: "bg-red/15 text-soft-red ring-red/30",
  progress: "bg-orange/15 text-soft-orange ring-orange/30",
  done: "bg-green/15 text-soft-green ring-green/30",
  sample: "bg-blue/15 text-soft-blue ring-blue/30",
};

export function StatusBadge({ label, tone }: { label: string; tone: keyof typeof TONE_CLASSES }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONE_CLASSES[tone]}`}>
      {label}
    </span>
  );
}
