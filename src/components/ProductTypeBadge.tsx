"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type ProductTypeRef = { id: string; name: string; color: string } | null | undefined;

/** Small colored dot; the type name shows as a tooltip. Nothing for no type. */
export function ProductTypeDot({ type, size = 8 }: { type: ProductTypeRef; size?: number }) {
  if (!type) return null;
  return (
    <span
      data-testid="type-dot"
      title={type.name}
      aria-label={`Mahsulot turi: ${type.name}`}
      role="img"
      className="inline-block shrink-0 rounded-full ring-1 ring-black/20"
      style={{ width: size, height: size, backgroundColor: type.color, boxShadow: `0 0 6px ${type.color}99` }}
    />
  );
}

/** Colored chip with the type name, or a dashed "Turi?" chip when unset. */
export function ProductTypeChip({ type, interactive = false }: { type: ProductTypeRef; interactive?: boolean }) {
  if (!type) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line/60 px-2 py-0.5 text-[11px] font-medium text-muted">
        Turi?
        {interactive && <ChevronDown size={11} />}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium text-ink"
      style={{ borderColor: `${type.color}80`, backgroundColor: `${type.color}1f` }}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: type.color }} />
      {type.name}
      {interactive && <ChevronDown size={11} className="text-muted" />}
    </span>
  );
}

/**
 * Admin table: the chip is a button; clicking it opens a small popover with
 * the type list. onPick resolves to an error message, or null on success.
 */
export function ProductTypePicker({
  modelName,
  value,
  types,
  onPick,
}: {
  modelName: string;
  value: ProductTypeRef;
  types: { id: string; name: string; color: string }[];
  onPick: (typeId: string) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fixed-position popover (the table scrolls and clips absolute children).
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // The popover is pinned to the viewport; close it instead of letting it
    // drift away from its chip when anything scrolls.
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && wrapRef.current?.contains(e.target)) return; // the list itself
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  const pick = async (id: string) => {
    if (id === value?.id) {
      setOpen(false);
      return;
    }
    setSaving(true);
    setError(null);
    const err = await onPick(id);
    setSaving(false);
    if (err) setError(err);
    else setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        data-testid="type-picker"
        onClick={() => {
          setError(null);
          const r = buttonRef.current?.getBoundingClientRect();
          if (r) {
            const left = Math.min(r.left, window.innerWidth - 216);
            setPos(r.bottom > window.innerHeight - 280 ? { left, bottom: window.innerHeight - r.top + 6 } : { left, top: r.bottom + 6 });
          }
          setOpen((v) => !v);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={value ? `${modelName}: mahsulot turi ${value.name}, o'zgartirish` : `${modelName}: mahsulot turini tanlash`}
        title={value ? "Mahsulot turini o'zgartirish" : "Mahsulot turini tanlash"}
        className="rounded-full hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan"
      >
        <ProductTypeChip type={value} interactive />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Mahsulot turi"
          className="panel fixed z-40 w-52 border-cyan/40 p-1.5 shadow-[0_12px_40px_rgb(2_6_30/0.6)]"
          style={pos}
        >
          <div className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Mahsulot turi</div>
          {types.length === 0 && <div className="px-2 py-2 text-xs text-muted">Turlar yo&apos;q. Avval tur qo&apos;shing.</div>}
          <div className="max-h-60 overflow-y-auto">
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={t.id === value?.id}
                disabled={saving}
                onClick={() => pick(t.id)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-ink enabled:hover:bg-primary/10 disabled:opacity-50"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: t.color }} />
                <span className="flex-1 truncate">{t.name}</span>
                {t.id === value?.id && <Check size={14} className="text-cyan" />}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-1 rounded-lg bg-red/10 px-2 py-1.5 text-xs font-medium text-soft-red">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
