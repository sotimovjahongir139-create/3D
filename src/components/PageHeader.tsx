import { Filter, ChevronDown } from "lucide-react";

export function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
      </div>
      <div className="flex items-center gap-2">
        <button className="flex items-center gap-1.5 btn-secondary px-4 py-2 text-sm">
          Oxirgi 30 kun
          <ChevronDown size={14} />
        </button>
        <button className="flex items-center gap-1.5 btn-primary px-4 py-2 text-sm">
          <Filter size={14} />
          Filtrlash
        </button>
      </div>
    </div>
  );
}
