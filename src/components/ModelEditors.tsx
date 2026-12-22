"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, X } from "lucide-react";
import { ModelThumb } from "@/components/ModelThumb";

const NUMBER_RE = /^\d{1,10}$/;
const NUMBER_INPUT_ERROR = "Faqat raqam kiriting (ko'pi bilan 10 ta raqam)";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

async function apiError(res: Response | null, fallback: string): Promise<string> {
  const body = res ? await res.json().catch(() => null) : null;
  return body?.error || fallback;
}

/** Read-only model number shown next to the name ("№ 1009"). */
export function ModelNumberTag({ number }: { number: string | null | undefined }) {
  if (!number) return null;
  return (
    <span data-testid="model-number" className="shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-cyan/90">
      № {number}
    </span>
  );
}

/**
 * Model number that turns into an input in place. Enter or "Saqlash" saves,
 * Escape cancels; an empty value clears the number.
 */
export function ModelNumberEditor({
  modelId,
  modelName,
  number,
  onSaved,
}: {
  modelId: string;
  modelName: string;
  number: string | null | undefined;
  onSaved: (number: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const start = () => {
    setValue(number ?? "");
    setError(null);
    setEditing(true);
  };
  const cancel = () => {
    if (saving) return;
    setEditing(false);
    setError(null);
  };
  const save = async () => {
    const v = value.trim();
    if (v !== "" && !NUMBER_RE.test(v)) {
      setError(NUMBER_INPUT_ERROR);
      return;
    }
    if (v === (number ?? "")) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/models/${modelId}/number`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelNumber: v }),
    }).catch(() => null);
    setSaving(false);
    if (!res || !res.ok) {
      setError(await apiError(res, "Raqamni saqlab bo'lmadi. Qaytadan urinib ko'ring."));
      return;
    }
    setEditing(false);
    onSaved(v || null);
  };

  if (!editing) {
    return number ? (
      <button
        type="button"
        onClick={start}
        data-testid="model-number"
        title="Raqamni o'zgartirish"
        aria-label={`${modelName}: raqam ${number}, o'zgartirish`}
        className="shrink-0 whitespace-nowrap rounded px-1 text-xs font-semibold tabular-nums text-cyan/90 hover:bg-primary/10 hover:text-cyan"
      >
        № {number}
      </button>
    ) : (
      <button
        type="button"
        onClick={start}
        data-testid="add-number"
        aria-label={`${modelName}: raqam qo'shish`}
        className="shrink-0 whitespace-nowrap text-xs font-medium text-cyan/80 underline decoration-dotted underline-offset-2 hover:text-cyan"
      >
        Raqam qo&apos;shish
      </button>
    );
  }

  return (
    <div className="relative flex items-center gap-1">
      <input
        autoFocus
        value={value}
        inputMode="numeric"
        maxLength={10}
        aria-label="Model raqami"
        aria-invalid={!!error}
        placeholder="Masalan: 1009"
        disabled={saving}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          setError(v.trim() !== "" && !NUMBER_RE.test(v.trim()) ? NUMBER_INPUT_ERROR : null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
        className={`field w-28 px-2 py-1 text-xs tabular-nums ${error ? "border-red/70" : ""}`}
      />
      <button type="button" onClick={save} disabled={saving} className="btn-primary flex items-center gap-1 px-2.5 py-1 text-xs">
        <Check size={12} />
        {saving ? "..." : "Saqlash"}
      </button>
      <button type="button" onClick={cancel} disabled={saving} aria-label="Bekor qilish" title="Bekor qilish (Esc)" className="icon-btn p-1">
        <X size={13} />
      </button>
      {error && (
        <p role="alert" className="absolute left-0 top-full z-10 mt-1 whitespace-nowrap rounded-md bg-red/15 px-2 py-1 text-[11px] font-medium text-soft-red">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Thumbnail with a camera badge: opens a file picker, shows a preview, and
 * saves with "Saqlash" (adds or replaces the photo).
 */
export function ModelPhotoEditor({
  modelId,
  modelName,
  imageUrl,
  size = 44,
  onSaved,
}: {
  modelId: string;
  modelName: string;
  imageUrl: string | null;
  size?: number;
  onSaved: (imageUrl: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const open = !!file || !!error;

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pickFile = () => {
    if (inputRef.current) inputRef.current.value = "";
    inputRef.current?.click();
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(null);
    setPreview(null);
    if (!PHOTO_TYPES.includes(f.type)) {
      setError(`"${f.name}" qabul qilinmadi: faqat JPG, PNG yoki WEBP rasm tanlang.`);
      return;
    }
    if (f.size > PHOTO_MAX_BYTES) {
      setError(`"${f.name}" juda katta: rasm hajmi 10 MB dan oshmasligi kerak.`);
      return;
    }
    setError(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const close = () => {
    if (saving) return;
    setFile(null);
    setPreview(null);
    setError(null);
  };

  const save = async () => {
    if (!file) return;
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`/api/models/${modelId}/photo`, { method: "POST", body: form }).catch(() => null);
    setSaving(false);
    if (!res || !res.ok) {
      setError(await apiError(res, "Rasmni saqlashda xatolik yuz berdi. Qaytadan urinib ko'ring."));
      return;
    }
    const body: { imageUrl: string } = await res.json();
    setFile(null);
    setPreview(null);
    onSaved(body.imageUrl);
  };

  const replacing = !!imageUrl;

  return (
    <>
      <button
        type="button"
        onClick={pickFile}
        data-testid="photo-button"
        aria-label={replacing ? `${modelName}: rasmni almashtirish` : `${modelName}: rasm qo'shish`}
        title={replacing ? "Rasmni almashtirish" : "Rasm qo'shish"}
        className="group relative shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan"
      >
        <ModelThumb src={imageUrl} alt={modelName} size={size} rounded="full" />
        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-bg bg-primary text-white shadow-[0_0_8px_rgb(var(--color-cyan)/0.6)] transition group-hover:scale-110">
          <Camera size={11} />
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={onChange}
        className="hidden"
        data-testid="photo-input"
      />

      {open && (
        <div className="modal-backdrop z-30">
          <div className="w-full max-w-sm panel p-6 shadow-lg" role="dialog" aria-label={replacing ? "Rasmni almashtirish" : "Rasm qo'shish"}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-ink">{replacing ? "Rasmni almashtirish" : "Rasm qo'shish"}</h3>
              <button onClick={close} disabled={saving} aria-label="Yopish" className="icon-btn p-1.5">
                <X size={16} />
              </button>
            </div>
            <p className="mb-3 text-sm text-ink/70">{modelName}</p>

            {preview && (
              <div className="flex items-end gap-3">
                {replacing && (
                  <div className="text-center">
                    <ModelThumb src={imageUrl} alt="Hozirgi rasm" size={56} rounded="lg" />
                    <div className="mt-1 text-[11px] text-muted">Hozirgi</div>
                  </div>
                )}
                <div className="text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview}
                    alt="Yangi rasm"
                    data-testid="photo-preview"
                    className="h-40 w-40 rounded-xl border border-cyan/40 object-cover"
                  />
                  <div className="mt-1 text-[11px] text-muted">Yangi</div>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-xs font-medium text-soft-red">
                {error}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              {!file && (
                <button onClick={pickFile} className="btn-secondary mr-auto px-4 py-2 text-sm">
                  Boshqa rasm tanlash
                </button>
              )}
              <button onClick={close} disabled={saving} className="btn-secondary px-4 py-2 text-sm">
                Bekor qilish
              </button>
              {file && (
                <button onClick={save} disabled={saving} className="btn-primary px-4 py-2 text-sm">
                  {saving ? "Saqlanmoqda..." : "Saqlash"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
