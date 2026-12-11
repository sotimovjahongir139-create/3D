import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body?.deadline) {
    return NextResponse.json({ error: "deadline talab qilinadi" }, { status: 400 });
  }
  const deadline = new Date(body.deadline);
  if (Number.isNaN(deadline.getTime())) {
    return NextResponse.json({ error: "Sana noto'g'ri" }, { status: 400 });
  }

  const exists = await prisma.productionItem.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!exists) {
    return NextResponse.json({ error: "Band topilmadi" }, { status: 404 });
  }

  const item = await prisma.productionItem.update({
    where: { id: params.id },
    data: { deadline },
  });

  return NextResponse.json(item);
}
