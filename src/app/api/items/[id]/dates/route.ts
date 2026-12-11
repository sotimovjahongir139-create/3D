import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api";
import { INVALID_DATE_ERROR, START_AFTER_DEADLINE_ERROR, parseDateInput, startIsAfterDeadline } from "@/lib/itemDates";

// PATCH { stageStart?, deadline? } -> updates the current stage's start date
// and/or deadline of one production item. Each field: "yyyy-MM-dd", or
// null/"" to clear it; a field that is not sent is left unchanged. Admin only.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireRole(["admin"]);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 });
  }

  const stageStart = parseDateInput(body.stageStart);
  const deadline = parseDateInput(body.deadline);
  if (stageStart === "invalid" || deadline === "invalid") {
    return NextResponse.json({ error: INVALID_DATE_ERROR }, { status: 400 });
  }
  if (stageStart === undefined && deadline === undefined) {
    return NextResponse.json({ error: "O'zgartirish uchun sana yuborilmadi" }, { status: 400 });
  }

  const item = await prisma.productionItem.findUnique({ where: { id: params.id } });
  if (!item) {
    return NextResponse.json({ error: "Band topilmadi" }, { status: 404 });
  }

  const nextStart = stageStart === undefined ? item.stageStart : stageStart;
  const nextDeadline = deadline === undefined ? item.deadline : deadline;
  if (startIsAfterDeadline(nextStart, nextDeadline)) {
    return NextResponse.json({ error: START_AFTER_DEADLINE_ERROR }, { status: 400 });
  }

  const updated = await prisma.productionItem.update({
    where: { id: params.id },
    data: { stageStart: nextStart, deadline: nextDeadline },
  });

  return NextResponse.json(updated);
}
