import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";
import { deleteModels } from "@/lib/deleteModels";
import { TYPE_ERRORS } from "@/lib/productTypes";
import { removeImageIfUnused } from "@/lib/storeImage";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 });
  }

  const existing = await prisma.productionModel.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  }

  // productTypeId: a type id to set it. Once a model has a type it cannot be
  // cleared back to "Turi?" (new models require one too).
  let productTypeId: string | undefined;
  if (body.productTypeId !== undefined) {
    if (typeof body.productTypeId !== "string" || !body.productTypeId) {
      return NextResponse.json({ error: TYPE_ERRORS.required }, { status: 400 });
    }
    const type = await prisma.productType.findUnique({ where: { id: body.productTypeId } });
    if (!type) return NextResponse.json({ error: TYPE_ERRORS.notFound }, { status: 400 });
    productTypeId = type.id;
  }

  const model = await prisma.productionModel.update({
    where: { id: params.id },
    data: {
      name: typeof body.name === "string" && body.name ? body.name : undefined,
      category: body.category !== undefined ? body.category || null : undefined,
      imageUrl: body.imageUrl !== undefined ? body.imageUrl || null : undefined,
      productTypeId,
    },
    include: { productType: true },
  });

  // A replaced photo that no other model uses is deleted.
  if (body.imageUrl !== undefined && existing.imageUrl && existing.imageUrl !== model.imageUrl) {
    await removeImageIfUnused(existing.imageUrl).catch((err) => console.error("[models] image cleanup failed:", err));
  }

  return NextResponse.json(model);
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  // Same cascade as bulk delete (items, history, proposals, uploaded image).
  const { deleted } = await deleteModels([params.id]);
  if (deleted === 0) {
    return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
