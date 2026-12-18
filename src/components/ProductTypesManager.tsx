"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { TYPE_COLOR_SWATCHES, TYPE_NAME_MAX } from "@/lib/productTypes";

export type ManagedType = { id: string; name: string; color: string; modelCount: number };

function ColorChoice({ value, onChange, idPrefix }: { value: string; onChange: (c: string) => void; idPrefix: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Rang">
      {TYPE_COLOR_SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value.toLowerCase() === c}
          aria-label={`Rang ${c}`}
          onClick={() => onChange(c)}
          className={`h-6 w-6 rounded-full ring-offset-2 ring-offset-card transition ${
            value.toLowerCase() === c ? "ring-2 ring-cyan" : "ring-1 ring-black/20 hover:scale-110"
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
      <label className="relative ml-1 flex h-6 cursor-pointer items-center gap-1 rounded-full border border-line/40 px-2 text-[11px] text-muted hover:border-cyan" title="Boshqa rang">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: value }} />
        Boshqa
        <input
          id={`${idPrefix}-custom-color`}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

async function errorOf(res: Response | null, fallback: string): Promise<string | null> {
  if (res && res.ok) return null;
  const body = res ? await res.json().catch(() => null) : null;
  return body?.error || fallback;
}

/** Admin dialog: add, rename, recolor and delete Mahsulot turlari. */
export function ProductTypesManager({
  types,
  onClose,
  onChanged,
}: {
  types: ManagedType[];
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(TYPE_COLOR_SWATCHES[0]);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (request: () => Promise<Response>, fallback: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const res = await request().catch(() => null);
    const err = await errorOf(res, fallback);
    setBusy(false);
    if (err) {
      setError(err);
      return false;
    }
    await onChanged();
    return true;
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setError("Tur nomini kiriting");
      return;
    }
    const ok = await run(
      () => fetch("/api/product-types", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, color: newColor }) }),
      "Turni qo'shib bo'lmadi"
    );
    if (ok) setNewName("");
  };

  const saveEdit = async () => {
    if (!editId) return;
    if (!editName.trim()) {
      setError("Tur nomini kiriting");
      return;
    }
    const ok = await run(
      () => fetch(`/api/product-types/${editId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: editName, color: editColor }) }),
      "Turni saqlab bo'lmadi"
    );
    if (ok) setEditId(null);
  };

  const remove = (t: ManagedType) =>
    run(() => fetch(`/api/product-types/${t.id}`, { method: "DELETE" }), "Turni o'chirib bo'lmadi");

  return (
    <div className="modal-backdrop z-30">
      <div className="w-full max-w-md panel p-6 shadow-lg" role="dialog" aria-label="Mahsulot turlari">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display font-bold text-ink">Mahsulot turlari</h3>
          <button onClick={onClose} aria-label="Yopish" className="icon-btn p-1.5">
            <X size={16} />
          </button>
        </div>

        <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto pr-1">
          {types.length === 0 && <li className="py-3 text-center text-sm text-muted">Turlar yo&apos;q</li>}
          {types.map((t) =>
            editId === t.id ? (
              <li key={t.id} data-testid="type-row" className="space-y-2 rounded-xl border border-cyan/50 p-2.5">
                <input
                  aria-label="Tur nomi"
                  value={editName}
                  maxLength={TYPE_NAME_MAX}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      saveEdit();
                    }
                  }}
                  className="w-full field px-3 py-1.5 text-sm"
                  autoFocus
                />
                <ColorChoice value={editColor} onChange={setEditColor} idPrefix={`edit-${t.id}`} />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditId(null)} disabled={busy} className="btn-secondary px-3 py-1.5 text-xs">
                    Bekor qilish
                  </button>
                  <button type="button" onClick={saveEdit} disabled={busy} className="btn-primary flex items-center gap-1 px-3 py-1.5 text-xs">
                    <Check size={13} />
                    Saqlash
                  </button>
                </div>
              </li>
            ) : (
              <li key={t.id} data-testid="type-row" className="flex items-center gap-2.5 rounded-xl border border-line/25 px-3 py-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: t.color, boxShadow: `0 0 6px ${t.color}99` }} />
                <span className="flex-1 truncate text-sm font-medium text-ink">{t.name}</span>
                <span className="text-xs text-muted">{t.modelCount} ta model</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditId(t.id);
                    setEditName(t.name);
                    setEditColor(t.color);
                    setError(null);
                  }}
                  disabled={busy}
                  aria-label={`${t.name}: tahrirlash`}
                  title="Nomini yoki rangini o'zgartirish"
                  className="icon-btn"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(t)}
                  disabled={busy}
                  aria-label={`${t.name}: o'chirish`}
                  title="O'chirish"
                  className="rounded-full p-2 text-muted hover:bg-red/10 hover:text-soft-red disabled:opacity-50"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            )
          )}
        </ul>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-xs font-medium text-soft-red">
            {error}
          </p>
        )}

        <form onSubmit={add} className="mt-4 space-y-2 border-t border-line/20 pt-4">
          <label htmlFor="new-type-name" className="block text-xs font-medium text-muted">
            Yangi tur
          </label>
          <div className="flex gap-2">
            <input
              id="new-type-name"
              value={newName}
              maxLength={TYPE_NAME_MAX}
              onChange={(e) => {
                setNewName(e.target.value);
                setError(null);
              }}
              placeholder="Masalan: Bolalar uchun"
              className="flex-1 field px-3 py-2 text-sm"
            />
            <button type="submit" disabled={busy} className="btn-primary flex items-center gap-1 px-3 py-2 text-sm">
              <Plus size={14} />
              Qo&apos;shish
            </button>
          </div>
          <ColorChoice value={newColor} onChange={setNewColor} idPrefix="new" />
        </form>
      </div>
    </div>
  );
}
