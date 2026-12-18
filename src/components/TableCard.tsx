"use client";

import { Search, ChevronDown } from "lucide-react";

export function TableCard({
  title,
  count,
  search,
  onSearchChange,
  sortValue,
  onSortChange,
  sortOptions,
  controls,
  children,
}: {
  title: string;
  count?: number;
  search: string;
  onSearchChange: (value: string) => void;
  sortValue: string;
  onSortChange: (value: string) => void;
  sortOptions: { value: string; label: string }[];
  /** Extra controls shown before the search box (filters, buttons). */
  controls?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-line/20">
        <div className="flex items-center gap-2">
          <h3 className="font-display font-bold text-ink text-sm sm:text-base">{title}</h3>
          {typeof count === "number" && <span className="text-xs text-muted">{count} ta</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Qidirish..."
              className="field rounded-full pl-8 pr-3 py-1.5 text-xs w-28 sm:w-40"
            />
          </div>
          <div className="relative">
            <select
              value={sortValue}
              onChange={(e) => onSortChange(e.target.value)}
              className="appearance-none field rounded-full pl-3 pr-7 py-1.5 text-xs"
            >
              {sortOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" />
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}
