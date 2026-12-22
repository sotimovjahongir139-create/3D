"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { format } from "date-fns";
import { Inbox } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { TableCard } from "@/components/TableCard";
import { PageHeader } from "@/components/PageHeader";
import { ModelThumb } from "@/components/ModelThumb";
import { ProductTypeDot } from "@/components/ProductTypeBadge";
import { ModelNumberEditor, ModelNumberTag, ModelPhotoEditor } from "@/components/ModelEditors";
import { ModelDetailModal, type ModelDetail } from "@/components/ModelDetailModal";
import { itemStatus } from "@/lib/labels";
import { useRefetchOnFocus } from "@/lib/useRefetchOnFocus";

type Item = {
  id: string;
  currentStage: string;
  stageStart: string | null;
  deadline: string | null;
  model: { id: string; modelNumber?: string | null; name: string; category: string | null; imageUrl: string | null; productType?: { id: string; name: string; color: string } | null };
};

const TITLES: Record<string, { title: string; subtitle: string }> = {
  umarxon: { title: "Modeller bo'limi", subtitle: "Modeller bosqichidagi bandlar navbati" },
  "3d": { title: "3D bo'limi", subtitle: "3D bosqichidagi bandlar navbati" },
  mold: { title: "Qolip bo'limi", subtitle: "Qolip bosqichidagi bandlar navbati" },
  tayorlash: { title: "Ishlab chiqarish bo'limi", subtitle: "Ishlab chiqarish bosqichidagi bandlar navbati" },
};

const SORT_OPTIONS = [
  { value: "deadline_asc", label: "Muddat bo'yicha" },
  { value: "name_asc", label: "Nomi bo'yicha" },
];

export function DepartmentQueue({ stage }: { stage: "umarxon" | "3d" | "mold" | "tayorlash" }) {
  const [items, setItems] = useState<Item[]>([]);
  const [finishingId, setFinishingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState(SORT_OPTIONS[0].value);
  const [selectedDetail, setSelectedDetail] = useState<ModelDetail | null>(null);
  // Only the 3D queue edits photos and numbers (the page is open to admin and
  // the 3D department; the API enforces the same rule).
  const canEditModel = stage === "3d";

  const load = useCallback(async () => {
    const res = await fetch(`/api/items?stage=${stage}`, { cache: "no-store" });
    const data = await res.json();
    setItems(Array.isArray(data) ? data : []);
  }, [stage]);

  useEffect(() => {
    load();
  }, [load]);
  useRefetchOnFocus(load);

  async function handleFinish(id: string) {
    setFinishingId(id);
    await fetch(`/api/items/${id}/finish`, { method: "POST" });
    setFinishingId(null);
    load();
  }

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = items.filter((i) => i.model.name.toLowerCase().includes(q) || (!!q && !!i.model.modelNumber?.includes(q)));
    rows = [...rows].sort((a, b) => {
      if (sort === "name_asc") return a.model.name.localeCompare(b.model.name);
      const aTime = a.deadline ? new Date(a.deadline).getTime() : Infinity;
      const bTime = b.deadline ? new Date(b.deadline).getTime() : Infinity;
      return aTime - bTime;
    });
    return rows;
  }, [items, search, sort]);

  const meta = TITLES[stage];

  return (
    <div>
      <PageHeader title={meta.title} subtitle={meta.subtitle} />

      <TableCard
        title="Navbat"
        count={visibleItems.length}
        search={search}
        onSearchChange={setSearch}
        sortValue={sort}
        onSortChange={setSort}
        sortOptions={SORT_OPTIONS}
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head">
              <th className="px-5 py-3 font-medium">Model</th>
              <th className="px-5 py-3 font-medium">Bosqichga tushgan sana</th>
              <th className="px-5 py-3 font-medium">Muddat</th>
              <th className="px-5 py-3 font-medium">Holat</th>
              <th className="px-5 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((item) => {
              const status = itemStatus(item.deadline ? new Date(item.deadline) : null, item.currentStage);
              return (
                <tr key={item.id} className="table-row h-[56px]">
                  <td className="px-5 py-3">
                    {(() => {
                      const openDetail = () =>
                        setSelectedDetail({
                          name: item.model.name,
                          modelNumber: item.model.modelNumber,
                          category: item.model.category,
                          imageUrl: item.model.imageUrl,
                          currentStage: item.currentStage,
                          stageStart: item.stageStart,
                          deadline: item.deadline,
                        });
                      return (
                        <div className="flex items-center gap-3">
                          {canEditModel ? (
                            <ModelPhotoEditor
                              modelId={item.model.id}
                              modelName={item.model.name}
                              imageUrl={item.model.imageUrl}
                              onSaved={load}
                            />
                          ) : (
                            <button type="button" onClick={openDetail} className="shrink-0 hover:opacity-80" aria-label={item.model.name}>
                              <ModelThumb src={item.model.imageUrl} alt={item.model.name} size={44} rounded="full" />
                            </button>
                          )}
                          <div>
                            <div className="flex items-center gap-1.5">
                              <button type="button" onClick={openDetail} className="whitespace-nowrap text-left font-medium text-ink hover:opacity-80">
                                {item.model.name}
                              </button>
                              <ProductTypeDot type={item.model.productType} />
                              {canEditModel ? (
                                <ModelNumberEditor
                                  modelId={item.model.id}
                                  modelName={item.model.name}
                                  number={item.model.modelNumber}
                                  onSaved={load}
                                />
                              ) : (
                                <ModelNumberTag number={item.model.modelNumber} />
                              )}
                            </div>
                            {item.model.category && <div className="text-xs text-muted">{item.model.category}</div>}
                          </div>
                        </div>
                      );
                    })()}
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
                    <button
                      onClick={() => handleFinish(item.id)}
                      disabled={finishingId === item.id}
                      className="btn-success px-3.5 py-1.5 text-xs"
                    >
                      Bajarildi
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleItems.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-sm text-muted">
                  <Inbox size={28} className="icon-glow mx-auto mb-2" />
                  Navbatda bandlar yo&apos;q
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableCard>

      <ModelDetailModal detail={selectedDetail} onClose={() => setSelectedDetail(null)} />
    </div>
  );
}
