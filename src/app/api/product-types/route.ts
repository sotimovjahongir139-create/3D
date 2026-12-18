import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";
import { TYPE_ERRORS, cleanTypeColor, cleanTypeName } from "@/lib/productTypes";

const ALL_ROLES = ["admin", "dept_3d", "dept_mold", "dept_sales"];

// GET -> every type with how many models use it. Any signed-in user.
export async function GET() {
  const { error } = await requireRole(ALL_ROLES);
  if (error) return error;

  const types = await prisma.productType.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { models: true } } },
  });
  return NextResponse.json(
    types.map(({ _count, ...t }) => ({ ...t, modelCount: _count.models }))
  );
}

// POST { name, color } -> new type at the end of the list. Admin only.
export async function POST(req: NextRequest) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  const name = cleanTypeName(body?.name);
  if ("error" in name) return NextResponse.json({ error: name.error }, { status: 400 });
  const color = cleanTypeColor(body?.color);
  if ("error" in color) return NextResponse.json({ error: color.error }, { status: 400 });

  const clash = await prisma.productType.findFirst({ where: { name: { equals: name.name, mode: "insensitive" } } });
  if (clash) return NextResponse.json({ error: TYPE_ERRORS.duplicate }, { status: 409 });

  const last = await prisma.productType.aggregate({ _max: { sortOrder: true } });
  const type = await prisma.productType.create({
    data: { name: name.name, color: color.color, sortOrder: (last._max.sortOrder ?? -1) + 1 },
  });
  return NextResponse.json({ ...type, modelCount: 0 }, { status: 201 });
}
