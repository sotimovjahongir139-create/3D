import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";

// Photo and model number can be changed by the admin (any model) and by the
// 3D department (only models that currently have an item in the 3D stage -
// the ones in its queue). Every other role is refused.

export const MODEL_NUMBER_RE = /^\d{1,10}$/;
export const MODEL_NUMBER_ERROR = "Raqam faqat raqamlardan iborat bo'lishi kerak (ko'pi bilan 10 ta)";
export const NOT_IN_3D_ERROR = "Bu model 3D bo'limi navbatida emas";

export const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_ERRORS = {
  missing: "Rasm tanlanmadi",
  type: "Faqat JPG, PNG yoki WEBP rasm qabul qilinadi",
  size: "Rasm hajmi 10 MB dan oshmasligi kerak",
  unreadable: "Fayl rasm emas yoki buzilgan. Boshqa rasm tanlang.",
  save: "Rasmni saqlashda xatolik yuz berdi. Qaytadan urinib ko'ring.",
} as const;

/** Returns the model, or the error response to send. */
export async function authorizeModelEdit(modelId: string) {
  const { user, error } = await requireRole(["admin", "dept_3d"]);
  if (error) return { error };

  const model = await prisma.productionModel.findUnique({
    where: { id: modelId },
    select: { id: true, imageUrl: true, items: { select: { currentStage: true } } },
  });
  if (!model) {
    return { error: NextResponse.json({ error: "Model topilmadi" }, { status: 404 }) };
  }
  if (user!.role === "dept_3d" && !model.items.some((i) => i.currentStage === "stage_3d")) {
    return { error: NextResponse.json({ error: NOT_IN_3D_ERROR }, { status: 403 }) };
  }
  return { model };
}
