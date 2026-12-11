import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/api";
import { deleteModels } from "@/lib/deleteModels";

const MAX_IDS = 1000;

// POST { ids: string[] } -> deletes those models and everything that belongs
// to them in one transaction. Admin only.
export async function POST(req: NextRequest) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  const ids: unknown = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string" && id.length > 0)) {
    return NextResponse.json({ error: "O'chirish uchun modellar tanlanmagan" }, { status: 400 });
  }
  if (ids.length > MAX_IDS) {
    return NextResponse.json({ error: `Bir martada ${MAX_IDS} tadan ko'p model o'chirib bo'lmaydi` }, { status: 400 });
  }

  try {
    const { deleted } = await deleteModels(ids as string[]);
    if (deleted === 0) {
      return NextResponse.json({ error: "Tanlangan modellar topilmadi" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    console.error("[bulk-delete] failed:", err);
    return NextResponse.json({ error: "Modellarni o'chirishda xatolik yuz berdi" }, { status: 500 });
  }
}
