import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";
import { deleteModels } from "@/lib/deleteModels";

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

  const model = await prisma.productionModel.update({
    where: { id: params.id },
    data: {
      name: typeof body.name === "string" && body.name ? body.name : undefined,
      category: body.category !== undefined ? body.category || null : undefined,
      imageUrl: body.imageUrl !== undefined ? body.imageUrl || null : undefined,
    },
  });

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
