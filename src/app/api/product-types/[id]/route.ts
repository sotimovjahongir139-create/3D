import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";
import { TYPE_ERRORS, cleanTypeColor, cleanTypeName } from "@/lib/productTypes";

// PATCH { name?, color? } -> rename and/or recolor. Admin only.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 });
  }

  const existing = await prisma.productType.findUnique({ where: { id: params.id } });
  if (!existing) return NextResponse.json({ error: TYPE_ERRORS.notFound }, { status: 404 });

  const data: { name?: string; color?: string } = {};
  if (body.name !== undefined) {
    const name = cleanTypeName(body.name);
    if ("error" in name) return NextResponse.json({ error: name.error }, { status: 400 });
    const clash = await prisma.productType.findFirst({
      where: { id: { not: params.id }, name: { equals: name.name, mode: "insensitive" } },
    });
    if (clash) return NextResponse.json({ error: TYPE_ERRORS.duplicate }, { status: 409 });
    data.name = name.name;
  }
  if (body.color !== undefined) {
    const color = cleanTypeColor(body.color);
    if ("error" in color) return NextResponse.json({ error: color.error }, { status: 400 });
    data.color = color.color;
  }

  const type = await prisma.productType.update({
    where: { id: params.id },
    data,
    include: { _count: { select: { models: true } } },
  });
  const { _count, ...rest } = type;
  return NextResponse.json({ ...rest, modelCount: _count.models });
}

// DELETE -> refused while any model uses the type. Admin only.
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const existing = await prisma.productType.findUnique({
    where: { id: params.id },
    include: { _count: { select: { models: true } } },
  });
  if (!existing) return NextResponse.json({ error: TYPE_ERRORS.notFound }, { status: 404 });
  if (existing._count.models > 0) {
    return NextResponse.json({ error: TYPE_ERRORS.inUse(existing._count.models) }, { status: 409 });
  }

  try {
    await prisma.productType.delete({ where: { id: params.id } });
  } catch {
    // A model got this type between the check and the delete: the foreign
    // key (onDelete: Restrict) refuses, report it the same way.
    const n = await prisma.productionModel.count({ where: { productTypeId: params.id } });
    return NextResponse.json({ error: TYPE_ERRORS.inUse(Math.max(n, 1)) }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
