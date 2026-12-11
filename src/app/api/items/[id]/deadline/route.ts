import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";
import { INVALID_DATE_ERROR, START_AFTER_DEADLINE_ERROR, startIsAfterDeadline } from "@/lib/itemDates";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body?.deadline) {
    return NextResponse.json({ error: "deadline talab qilinadi" }, { status: 400 });
  }
  const deadline = new Date(body.deadline);
  if (Number.isNaN(deadline.getTime())) {
    return NextResponse.json({ error: INVALID_DATE_ERROR }, { status: 400 });
  }

  const existing = await prisma.productionItem.findUnique({ where: { id: params.id }, select: { stageStart: true } });
  if (!existing) {
    return NextResponse.json({ error: "Band topilmadi" }, { status: 404 });
  }
  if (startIsAfterDeadline(existing.stageStart, deadline)) {
    return NextResponse.json({ error: START_AFTER_DEADLINE_ERROR }, { status: 400 });
  }

  const item = await prisma.productionItem.update({
    where: { id: params.id },
    data: { deadline },
  });

  return NextResponse.json(item);
}
