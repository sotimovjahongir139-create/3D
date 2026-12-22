"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { format } from "date-fns";
import { CalendarDays, ChevronDown, Trash2, ImagePlus, Workflow, X, Inbox, Tags } from "lucide-react";
import { StageBadge } from "@/components/StageBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { TableCard } from "@/components/TableCard";
import { PageHeader } from "@/components/PageHeader";
import { ModelThumb } from "@/components/ModelThumb";
import { ModelDetailModal, type ModelDetail } from "@/components/ModelDetailModal";
import { ProductTypePicker } from "@/components/ProductTypeBadge";
import { ModelNumberEditor } from "@/components/ModelEditors";
import { ProductTypesManager, type ManagedType } from "@/components/ProductTypesManager";
import { itemStatus } from "@/lib/labels";
import { useRefetchOnFocus } from "@/lib/useRefetchOnFocus";

type ModelItem = {
  id: string;
  currentStage: string;
  stageStart: string | null;
  deadline: string | null;
};

type ModelRow = {
  id: string;
  name: string;
  modelNumber: string | null;
  category: string | null;
  imageUrl: string | null;
  productType: { id: string; name: string; color: string } | null;
  items: ModelItem[];
};

// Type filter values besides a type id.
const TYPE_FILTER_ALL = "";
const TYPE_FILTER_NONE = "__none";

const SORT_OPTIONS = [
  { value: "name_asc", label: "Nomi bo'yicha" },
  { value: "stage", label: "Bosqich bo'yicha" },
];

const STAGE_OPTIONS = [
  { value: "umarxon", label: "Modeller" },
  { value: "3d", label: "3D" },
  { value: "mold", label: "Qolip" },
  { value: "tayorlash", label: "Ishlab chiqarish" },
  { value: "sales", label: "Sotuv" },
];

const STAGE_KEY_BY_ENUM: Record<string, string> = {
  stage_umarxon: "umarxon",
  stage_3d: "3d",
  stage_mold: "mold",
  stage_tayorlash: "tayorlash",
  stage_sales: "sales",
};

function today() {
  return format(new Date(), "yyyy-MM-dd");
}

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];
const HEIC_EXT_RE = /\.(heic|heif)$/i;
const MAX_IMAGE_SIZE = 20 * 1024 * 1024; // mobile camera originals run larger than desktop exports

function isAcceptableImage(file: File): boolean {
  if (ALLOWED_IMAGE_TYPES.includes(file.type)) return true;
  // Some mobile browsers send an empty/generic MIME type for HEIC files.
  if (!file.type || file.type === "application/octet-stream") return HEIC_EXT_RE.test(file.name);
  return false;
}

function isHeic(file: File): boolean {
  return file.type === "image/heic" || file.type === "image/heif" || HEIC_EXT_RE.test(file.name);
}

export function AdminModels() {
  const [models, setModels] = useState<ModelRow[]>([]);
  const [name, setName] = useState("");
  const [productTypeId, setProductTypeId] = useState("");
  const [types, setTypes] = useState<ManagedType[]>([]);
  const [typeFilter, setTypeFilter] = useState(TYPE_FILTER_ALL);
  const [typesOpen, setTypesOpen] = useState(false);
  const [stage, setStage] = useState("umarxon");
  const [stageStart, setStageStart] = useState(today());
  const [deadline, setDeadline] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState(SORT_OPTIONS[0].value);
  const [editingDates, setEditingDates] = useState<{ itemId: string; name: string } | null>(null);
  const [editStartValue, setEditStartValue] = useState("");
  const [editDeadlineValue, setEditDeadlineValue] = useState("");
  const [editDatesError, setEditDatesError] = useState<string | null>(null);
  const [editDatesSaving, setEditDatesSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [deletingModel, setDeletingModel] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<ModelDetail | null>(null);
  const [editingModel, setEditingModel] = useState<{ id: string; name: string; imageUrl: string | null } | null>(null);
  const [editingStageItem, setEditingStageItem] = useState<{ id: string; name: string } | null>(null);
  const [editStageValue, setEditStageValue] = useState("3d");
  const [editStageSubmitting, setEditStageSubmitting] = useState(false);
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [editImageError, setEditImageError] = useState<string | null>(null);
  const [editImageSubmitting, setEditImageSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/models", { cache: "no-store" });
    const data = await res.json();
    setModels(Array.isArray(data) ? data : []);
  }, []);

  const loadTypes = useCallback(async () => {
    const res = await fetch("/api/product-types", { cache: "no-store" });
    const data = await res.json().catch(() => null);
    setTypes(Array.isArray(data) ? data : []);
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([load(), loadTypes()]);
  }, [load, loadTypes]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);
  useRefetchOnFocus(loadAll);

  // A filter or form choice pointing at a type that was deleted falls back.
  useEffect(() => {
    if (typeFilter && typeFilter !== TYPE_FILTER_NONE && !types.some((t) => t.id === typeFilter)) setTypeFilter(TYPE_FILTER_ALL);
    if (productTypeId && !types.some((t) => t.id === productTypeId)) setProductTypeId("");
  }, [types, typeFilter, productTypeId]);

  async function setModelType(modelId: string, typeId: string): Promise<string | null> {
    const res = await fetch(`/api/models/${modelId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productTypeId: typeId }),
    }).catch(() => null);
    if (!res || !res.ok) {
      const body = res ? await res.json().catch(() => null) : null;
      return body?.error || "Turni saqlab bo'lmadi. Qaytadan urinib ko'ring.";
    }
    await loadAll();
    return null;
  }

  // Drop selections for models that no longer exist (deleted here or elsewhere).
  useEffect(() => {
    setSelectedIds((prev) => {
      const existing = new Set(models.map((m) => m.id));
      const next = new Set(Array.from(prev).filter((id) => existing.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [models]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setImageError(null);
    setFormError(null);
    if (file) {
      console.log(`[upload] file selected: name=${file.name} type=${file.type || "(bo'sh)"} size=${file.size}`);
      if (!isAcceptableImage(file)) {
        const message = `Rasm qabul qilinmadi: "${file.name}" fayl turi (${file.type || "noma'lum"}) qo'llab-quvvatlanmaydi. Faqat JPG, PNG, WEBP, GIF yoki HEIC fayllar qabul qilinadi — model rasmsiz saqlanadi.`;
        console.error(`[upload] client rejected file: unsupported type "${file.type}"`);
        setImageError("Faqat JPG, PNG, WEBP, GIF yoki HEIC fayllar qabul qilinadi");
        setFormError(message);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setImageFile(null);
        setImagePreview(null);
        return;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        const message = `Rasm qabul qilinmadi: "${file.name}" fayl hajmi 20MB dan oshib ketdi — model rasmsiz saqlanadi.`;
        console.error(`[upload] client rejected file: too large (${file.size} bytes)`);
        setImageError("Fayl hajmi 20MB dan oshmasligi kerak");
        setFormError(message);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setImageFile(null);
        setImagePreview(null);
        return;
      }
      // HEIC can't be decoded by <img> in any browser but Safari - the
      // server converts it on upload, but a local blob-URL preview here
      // would just render broken. Skip the preview for HEIC specifically.
      setImageFile(file);
      setImagePreview(isHeic(file) ? null : URL.createObjectURL(file));
      return;
    }
    setImageFile(null);
    setImagePreview(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name) return;
    if (!productTypeId) {
      setFormError("Mahsulot turini tanlang");
      return;
    }
    if (imageError) {
      console.error("[upload] blocked submit: unresolved image rejection still pending");
      setFormError(`Rasm hali saqlanmadi (${imageError}). Boshqa rasm tanlang yoki rasmsiz davom eting.`);
      return;
    }
    setFormError(null);
    setSubmitting(true);

    let imageUrl: string | null = null;
    if (imageFile) {
      console.log(`[upload] uploading ${imageFile.name} (${imageFile.size} bytes)...`);
      const formData = new FormData();
      formData.append("file", imageFile);
      const uploadRes = await fetch("/api/upload", { method: "POST", body: formData }).catch((err) => {
        console.error("[upload] network error during upload request:", err);
        return null;
      });
      if (!uploadRes || !uploadRes.ok) {
        const body = uploadRes ? await uploadRes.json().catch(() => null) : null;
        console.error(`[upload] upload failed: status=${uploadRes?.status} body=`, body);
        setFormError(body?.error || "Rasmni yuklashda xatolik yuz berdi");
        setSubmitting(false);
        return;
      }
      const uploadData = await uploadRes.json();
      imageUrl = uploadData.url;
      console.log(`[upload] upload succeeded, url=${imageUrl}`);
    }

    const createRes = await fetch("/api/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        productTypeId,
        stage,
        stageStart,
        deadline: deadline || null,
        imageUrl,
      }),
    }).catch((err) => {
      console.error("[upload] network error during model create request:", err);
      return null;
    });

    if (!createRes || !createRes.ok) {
      const body = createRes ? await createRes.json().catch(() => null) : null;
      console.error(`[upload] model create failed: status=${createRes?.status} body=`, body);
      setFormError(body?.error || "Modelni saqlashda xatolik yuz berdi");
      setSubmitting(false);
      return;
    }
    console.log(`[upload] model created successfully with imageUrl=${imageUrl}`);

    setName("");
    setProductTypeId("");
    setStage("umarxon");
    setStageStart(today());
    setDeadline("");
    setImageFile(null);
    setImagePreview(null);
    setImageError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setSubmitting(false);
    loadAll();
  }

  function handleEditImageFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setEditImageError(null);
    if (file) {
      console.log(`[upload] edit: file selected: name=${file.name} type=${file.type || "(bo'sh)"} size=${file.size}`);
      if (!isAcceptableImage(file)) {
        console.error(`[upload] edit: client rejected file: unsupported type "${file.type}"`);
        setEditImageError("Faqat JPG, PNG, WEBP, GIF yoki HEIC fayllar qabul qilinadi");
        if (editFileInputRef.current) editFileInputRef.current.value = "";
        setEditImageFile(null);
        setEditImagePreview(null);
        return;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        console.error(`[upload] edit: client rejected file: too large (${file.size} bytes)`);
        setEditImageError("Fayl hajmi 20MB dan oshmasligi kerak");
        if (editFileInputRef.current) editFileInputRef.current.value = "";
        setEditImageFile(null);
        setEditImagePreview(null);
        return;
      }
      setEditImageFile(file);
      setEditImagePreview(isHeic(file) ? null : URL.createObjectURL(file));
      return;
    }
    setEditImageFile(null);
    setEditImagePreview(null);
  }

  async function handleEditImageSave() {
    if (!editingModel) return;
    if (editImageError) return;
    setEditImageSubmitting(true);

    // Same /api/upload endpoint and client validation as the create form, so
    // create and edit can never diverge in how an image is processed.
    let imageUrl = editingModel.imageUrl;
    if (editImageFile) {
      console.log(`[upload] edit: uploading ${editImageFile.name} (${editImageFile.size} bytes)...`);
      const formData = new FormData();
      formData.append("file", editImageFile);
      const uploadRes = await fetch("/api/upload", { method: "POST", body: formData }).catch((err) => {
        console.error("[upload] edit: network error during upload request:", err);
        return null;
      });
      if (!uploadRes || !uploadRes.ok) {
        const body = uploadRes ? await uploadRes.json().catch(() => null) : null;
        console.error(`[upload] edit: upload failed: status=${uploadRes?.status} body=`, body);
        setEditImageError(body?.error || "Rasmni yuklashda xatolik yuz berdi");
        setEditImageSubmitting(false);
        return;
      }
      const uploadData = await uploadRes.json();
      imageUrl = uploadData.url;
      console.log(`[upload] edit: upload succeeded, url=${imageUrl}`);
    }

    const patchRes = await fetch(`/api/models/${editingModel.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageUrl }),
    }).catch((err) => {
      console.error("[upload] edit: network error during model update request:", err);
      return null;
    });

    if (!patchRes || !patchRes.ok) {
      const body = patchRes ? await patchRes.json().catch(() => null) : null;
      console.error(`[upload] edit: model update failed: status=${patchRes?.status} body=`, body);
      setEditImageError(body?.error || "Modelni yangilashda xatolik yuz berdi");
      setEditImageSubmitting(false);
      return;
    }
    console.log(`[upload] edit: model updated successfully with imageUrl=${imageUrl}`);

    setEditingModel(null);
    setEditImageFile(null);
    setEditImagePreview(null);
    setEditImageError(null);
    setEditImageSubmitting(false);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    load();
  }

  function closeDatesDialog() {
    setEditingDates(null);
    setEditStartValue("");
    setEditDeadlineValue("");
    setEditDatesError(null);
  }

  async function handleDatesSave() {
    if (!editingDates) return;
    // "yyyy-MM-dd" strings compare correctly as text.
    if (editStartValue && editDeadlineValue && editStartValue > editDeadlineValue) {
      setEditDatesError("Bosqichga tushgan sana muddatdan keyin bo'lishi mumkin emas");
      return;
    }
    setEditDatesSaving(true);
    setEditDatesError(null);
    try {
      const res = await fetch(`/api/items/${editingDates.itemId}/dates`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stageStart: editStartValue || null, deadline: editDeadlineValue || null }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setEditDatesError(body?.error || "Sanalarni saqlab bo'lmadi. Qaytadan urinib ko'ring.");
        return;
      }
      closeDatesDialog();
      load();
    } catch {
      setEditDatesError("Sanalarni saqlab bo'lmadi. Qaytadan urinib ko'ring.");
    } finally {
      setEditDatesSaving(false);
    }
  }

  async function handleBulkDeleteConfirm() {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    setBulkError(null);
    try {
      const res = await fetch("/api/models/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setBulkError(body?.error || "Modellarni o'chirishda xatolik yuz berdi");
        return;
      }
      setSelectedIds(new Set());
      setBulkConfirmOpen(false);
      load();
    } catch {
      setBulkError("Modellarni o'chirishda xatolik yuz berdi");
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleStageSave() {
    if (!editingStageItem) return;
    setEditStageSubmitting(true);
    await fetch(`/api/items/${editingStageItem.id}/stage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: editStageValue }),
    });
    setEditStageSubmitting(false);
    setEditingStageItem(null);
    load();
  }

  async function handleDeleteConfirm() {
    if (!deletingModel) return;
    setDeleting(true);
    await fetch(`/api/models/${deletingModel.id}`, { method: "DELETE" });
    setDeleting(false);
    setDeletingModel(null);
    load();
  }

  const rows = useMemo(() => models.flatMap((model) => model.items.map((item) => ({ model, item }))), [models]);

  const visibleRows = useMemo(() => {
    // Search matches the model name or its number.
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => r.model.name.toLowerCase().includes(q) || (!!q && !!r.model.modelNumber?.includes(q)));
    if (typeFilter === TYPE_FILTER_NONE) list = list.filter((r) => !r.model.productType);
    else if (typeFilter) list = list.filter((r) => r.model.productType?.id === typeFilter);
    list = [...list].sort((a, b) => {
      if (sort === "stage") return a.item.currentStage.localeCompare(b.item.currentStage);
      return a.model.name.localeCompare(b.model.name);
    });
    return list;
  }, [rows, search, sort, typeFilter]);

  // Selection is per model: a model with several items has several rows, and
  // ticking any of them selects (and deletes) the whole model.
  const visibleModelIds = useMemo(() => Array.from(new Set(visibleRows.map((r) => r.model.id))), [visibleRows]);
  const selectedVisibleCount = visibleModelIds.filter((id) => selectedIds.has(id)).length;
  const allVisibleSelected = visibleModelIds.length > 0 && selectedVisibleCount === visibleModelIds.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
    }
  }, [selectedVisibleCount, allVisibleSelected]);

  function toggleModel(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleModelIds.forEach((id) => next.delete(id));
      else visibleModelIds.forEach((id) => next.add(id));
      return next;
    });
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Admin — modellar" subtitle="Yangi model qo'shish va sanalarni belgilash" />

      <form
        onSubmit={handleCreate}
        className="panel p-5 grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end"
      >
        {formError && (
          <div role="alert" className="sm:col-span-4 lg:col-span-7 rounded-xl bg-red/10 px-3 py-2 text-xs font-medium text-soft-red">{formError}</div>
        )}
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-muted mb-1.5">Rasm</label>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line/50 bg-bg text-muted hover:border-cyan hover:text-cyan"
          >
            {imagePreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imagePreview} alt="" className="h-full w-full object-cover" />
            ) : imageFile ? (
              <span className="text-[10px] font-semibold text-cyan">HEIC</span>
            ) : (
              <ImagePlus size={18} />
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
            onChange={handleFileChange}
            className="hidden"
          />
          {imageError && (
            <div className="mt-1">
              <p className="text-[11px] font-medium text-soft-red">{imageError}</p>
              <button
                type="button"
                onClick={() => {
                  setImageError(null);
                  setFormError(null);
                }}
                className="text-[11px] font-medium text-muted underline hover:text-ink"
              >
                Rasmsiz davom etish
              </button>
            </div>
          )}
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-muted mb-1.5">Model nomi</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full field px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-1">
          <label htmlFor="new-model-type" className="block text-xs font-medium text-muted mb-1.5">
            Mahsulot turi
          </label>
          <select
            id="new-model-type"
            value={productTypeId}
            onChange={(e) => {
              setProductTypeId(e.target.value);
              setFormError(null);
            }}
            required
            className={`w-full field px-3 py-2 text-sm ${productTypeId ? "" : "text-muted"}`}
          >
            <option value="" disabled>
              Turini tanlang
            </option>
            {types.map((t) => (
              <option key={t.id} value={t.id} className="text-ink">
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-muted mb-1.5">Bosqich</label>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="w-full field px-3 py-2 text-sm"
          >
            {STAGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-muted mb-1.5">Bosqichga tushgan sana</label>
          <input
            type="date"
            value={stageStart}
            onChange={(e) => setStageStart(e.target.value)}
            className="w-full field px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-muted mb-1.5">Muddat</label>
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="w-full field px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-1">
          <button
            type="submit"
            disabled={submitting}
            className="w-full btn-primary py-2.5 text-sm"
          >
            {submitting ? "Yuklanmoqda..." : "Qo'shish"}
          </button>
        </div>
      </form>

      {selectedIds.size > 0 && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-red/40 px-4 sm:px-5 py-3">
          <span className="text-sm text-ink">
            <span className="font-semibold">{selectedIds.size}</span> ta model tanlandi
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelectedIds(new Set())} className="btn-secondary px-4 py-2 text-sm">
              Tanlovni bekor qilish
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkError(null);
                setBulkConfirmOpen(true);
              }}
              className="btn-danger flex items-center gap-1.5 px-4 py-2 text-sm"
            >
              <Trash2 size={15} />
              Tanlanganlarni o&apos;chirish ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      <TableCard
        title="Modellar"
        count={visibleRows.length}
        search={search}
        onSearchChange={setSearch}
        sortValue={sort}
        onSortChange={setSort}
        sortOptions={SORT_OPTIONS}
        controls={
          <>
            <div className="relative">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Mahsulot turi bo'yicha filtr"
                className="appearance-none field rounded-full pl-3 pr-7 py-1.5 text-xs"
              >
                <option value={TYPE_FILTER_ALL}>Barcha turlar</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
                <option value={TYPE_FILTER_NONE}>Turi belgilanmagan</option>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" />
            </div>
            <button
              type="button"
              onClick={() => setTypesOpen(true)}
              className="btn-secondary flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"
            >
              <Tags size={13} />
              Mahsulot turlari
            </button>
          </>
        }
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head">
              <th className="w-10 pl-5 pr-1 py-3">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                  disabled={visibleModelIds.length === 0}
                  aria-label="Hammasini tanlash"
                  title="Hammasini tanlash"
                  className="h-4 w-4 cursor-pointer accent-cyan disabled:cursor-not-allowed"
                />
              </th>
              <th className="px-5 py-3 font-medium">Model</th>
              <th className="px-5 py-3 font-medium">Bosqich</th>
              <th className="px-5 py-3 font-medium">Boshlangan sana</th>
              <th className="px-5 py-3 font-medium">Muddat</th>
              <th className="px-5 py-3 font-medium">Holat</th>
              <th className="px-5 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map(({ model, item }) => {
              const status = itemStatus(item.deadline ? new Date(item.deadline) : null, item.currentStage);
              return (
                <tr key={item.id} className={`table-row h-[60px] ${selectedIds.has(model.id) ? "bg-primary/[0.08]" : ""}`}>
                  <td className="w-10 pl-5 pr-1 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(model.id)}
                      onChange={() => toggleModel(model.id)}
                      aria-label={`${model.name} ni tanlash`}
                      className="h-4 w-4 cursor-pointer accent-cyan"
                    />
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDetail({
                          name: model.name,
                          modelNumber: model.modelNumber,
                          category: model.category,
                          imageUrl: model.imageUrl,
                          currentStage: item.currentStage,
                          stageStart: item.stageStart,
                          deadline: item.deadline,
                        })
                      }
                      className="flex items-center gap-3 text-left hover:opacity-80"
                    >
                      <ModelThumb src={model.imageUrl} alt={model.name} size={44} rounded="lg" />
                      <div>
                        <div className="whitespace-nowrap font-medium text-ink">{model.name}</div>
                        {model.category && <div className="text-xs text-muted">{model.category}</div>}
                      </div>
                    </button>
                    <ModelNumberEditor modelId={model.id} modelName={model.name} number={model.modelNumber} onSaved={() => load()} />
                    <div className="shrink-0">
                    <ProductTypePicker
                      modelName={model.name}
                      value={model.productType}
                      types={types}
                      onPick={(typeId) => setModelType(model.id, typeId)}
                    />
                    </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <StageBadge stage={item.currentStage} />
                  </td>
                  <td className="px-5 py-3 text-ink/70">
                    {item.stageStart ? format(new Date(item.stageStart), "dd.MM.yyyy") : "—"}
                  </td>
                  <td className="px-5 py-3 text-ink/70">
                    {item.deadline ? format(new Date(item.deadline), "dd.MM.yyyy") : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge label={status.label} tone={status.tone} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingModel({ id: model.id, name: model.name, imageUrl: model.imageUrl })}
                        aria-label="Rasmni tahrirlash"
                        title="Rasmni tahrirlash"
                        className="icon-btn"
                      >
                        <ImagePlus size={15} />
                      </button>
                      <button
                        onClick={() => {
                          setEditingStageItem({ id: item.id, name: model.name });
                          setEditStageValue(STAGE_KEY_BY_ENUM[item.currentStage] ?? "3d");
                        }}
                        aria-label="Bosqichni o'zgartirish"
                        title="Bosqichni o'zgartirish"
                        className="icon-btn"
                      >
                        <Workflow size={15} />
                      </button>
                      <button
                        onClick={() => {
                          setEditingDates({ itemId: item.id, name: model.name });
                          setEditStartValue(item.stageStart ? format(new Date(item.stageStart), "yyyy-MM-dd") : "");
                          setEditDeadlineValue(item.deadline ? format(new Date(item.deadline), "yyyy-MM-dd") : "");
                          setEditDatesError(null);
                        }}
                        aria-label="Sanalarni tahrirlash"
                        title="Sanalarni tahrirlash"
                        className="icon-btn"
                      >
                        <CalendarDays size={15} />
                      </button>
                      <button
                        onClick={() => setDeletingModel({ id: model.id, name: model.name })}
                        aria-label="O'chirish"
                        title="O'chirish"
                        className="rounded-full p-2 text-muted hover:bg-red/10 hover:text-soft-red"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-sm text-muted">
                  <Inbox size={28} className="icon-glow mx-auto mb-2" />
                  Modellar yo&apos;q
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableCard>

      {editingModel && (
        <div className="modal-backdrop z-30">
          <div className="w-full max-w-sm panel p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-ink">Rasmni tahrirlash</h3>
              <button
                onClick={() => {
                  setEditingModel(null);
                  setEditImageFile(null);
                  setEditImagePreview(null);
                  setEditImageError(null);
                  if (editFileInputRef.current) editFileInputRef.current.value = "";
                }}
                aria-label="Yopish"
                className="icon-btn p-1.5"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mb-3 text-sm text-ink/70">{editingModel.name}</p>
            <button
              type="button"
              onClick={() => editFileInputRef.current?.click()}
              className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line/50 bg-bg text-muted hover:border-cyan hover:text-cyan"
            >
              {editImagePreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={editImagePreview} alt="" className="h-full w-full object-cover" />
              ) : editImageFile ? (
                <span className="text-[10px] font-semibold text-cyan">HEIC</span>
              ) : editingModel.imageUrl ? (
                <ModelThumb src={editingModel.imageUrl} alt={editingModel.name} size={80} rounded="lg" />
              ) : (
                <ImagePlus size={22} />
              )}
            </button>
            <input
              ref={editFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
              onChange={handleEditImageFileChange}
              className="hidden"
            />
            {editImageError && <p className="mt-1.5 text-[11px] font-medium text-soft-red">{editImageError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  setEditingModel(null);
                  setEditImageFile(null);
                  setEditImagePreview(null);
                  setEditImageError(null);
                  if (editFileInputRef.current) editFileInputRef.current.value = "";
                }}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Bekor qilish
              </button>
              <button
                onClick={handleEditImageSave}
                disabled={editImageSubmitting || !!editImageError}
                className="btn-primary px-4 py-2 text-sm"
              >
                {editImageSubmitting ? "Saqlanmoqda..." : "Saqlash"}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingDates && (
        <div className="modal-backdrop z-30">
          <div className="w-full max-w-sm panel p-6 shadow-lg" role="dialog" aria-label="Sanalarni tahrirlash">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-ink">Sanalarni tahrirlash</h3>
              <button onClick={closeDatesDialog} aria-label="Yopish" className="icon-btn p-1.5">
                <X size={16} />
              </button>
            </div>
            <p className="mb-3 text-sm text-ink/70">{editingDates.name}</p>
            <div className="space-y-3">
              <div>
                <label htmlFor="edit-stage-start" className="block text-xs font-medium text-muted mb-1.5">
                  Bosqichga tushgan sana
                </label>
                <input
                  id="edit-stage-start"
                  type="date"
                  value={editStartValue}
                  max={editDeadlineValue || undefined}
                  onChange={(e) => {
                    setEditStartValue(e.target.value);
                    setEditDatesError(null);
                  }}
                  className="w-full field px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-deadline" className="block text-xs font-medium text-muted mb-1.5">
                  Muddat
                </label>
                <input
                  id="edit-deadline"
                  type="date"
                  value={editDeadlineValue}
                  min={editStartValue || undefined}
                  onChange={(e) => {
                    setEditDeadlineValue(e.target.value);
                    setEditDatesError(null);
                  }}
                  className="w-full field px-3 py-2 text-sm"
                />
              </div>
            </div>
            {editDatesError && (
              <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-xs font-medium text-soft-red">
                {editDatesError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={closeDatesDialog} className="btn-secondary px-4 py-2 text-sm">
                Bekor qilish
              </button>
              <button onClick={handleDatesSave} disabled={editDatesSaving} className="btn-primary px-4 py-2 text-sm">
                {editDatesSaving ? "Saqlanmoqda..." : "Saqlash"}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingStageItem && (
        <div className="modal-backdrop z-30">
          <div className="w-full max-w-sm panel p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-ink">Bosqichni o&apos;zgartirish</h3>
              <button
                onClick={() => setEditingStageItem(null)}
                aria-label="Yopish"
                className="icon-btn p-1.5"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mb-3 text-sm text-ink/70">{editingStageItem.name}</p>
            <label className="block text-xs font-medium text-muted mb-1.5">Yangi bosqich</label>
            <select
              value={editStageValue}
              onChange={(e) => setEditStageValue(e.target.value)}
              className="w-full field px-3 py-2 text-sm"
            >
              {STAGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setEditingStageItem(null)}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Bekor qilish
              </button>
              <button
                onClick={handleStageSave}
                disabled={editStageSubmitting}
                className="btn-primary px-4 py-2 text-sm"
              >
                {editStageSubmitting ? "Saqlanmoqda..." : "Saqlash"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingModel && (
        <div className="modal-backdrop z-30">
          <div className="w-full max-w-sm panel p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-ink">O&apos;chirish</h3>
              <button
                onClick={() => setDeletingModel(null)}
                aria-label="Yopish"
                className="icon-btn p-1.5"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-sm text-ink/70">
              <span className="font-medium text-ink">{deletingModel.name}</span> — bu modelni o&apos;chirmoqchimisiz?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setDeletingModel(null)}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Yo&apos;q
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="btn-danger px-4 py-2 text-sm"
              >
                {deleting ? "O'chirilmoqda..." : "Ha"}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkConfirmOpen && (
        <div className="modal-backdrop z-30">
          <div className="w-full max-w-sm panel p-6 shadow-lg" role="dialog" aria-label="Modellarni o'chirish">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-ink">Modellarni o&apos;chirish</h3>
              <button
                onClick={() => setBulkConfirmOpen(false)}
                disabled={bulkDeleting}
                aria-label="Yopish"
                className="icon-btn p-1.5"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-sm text-ink/80">
              <span className="font-semibold text-ink">{selectedIds.size} ta model</span> va ularga tegishli barcha
              ma&apos;lumotlar (bosqichlar, sanalar, tarix, rasmlar) o&apos;chiriladi.
            </p>
            <p className="mt-2 text-sm font-medium text-soft-red">Bu amalni ortga qaytarib bo&apos;lmaydi.</p>
            {bulkError && (
              <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-xs font-medium text-soft-red">
                {bulkError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setBulkConfirmOpen(false)}
                disabled={bulkDeleting}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Bekor qilish
              </button>
              <button onClick={handleBulkDeleteConfirm} disabled={bulkDeleting} className="btn-danger px-4 py-2 text-sm">
                {bulkDeleting ? "O'chirilmoqda..." : "O'chirish"}
              </button>
            </div>
          </div>
        </div>
      )}

      {typesOpen && (
        <ProductTypesManager types={types} onClose={() => setTypesOpen(false)} onChanged={loadAll} />
      )}

      <ModelDetailModal detail={selectedDetail} onClose={() => setSelectedDetail(null)} />
    </div>
  );
}
