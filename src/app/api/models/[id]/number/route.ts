import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MODEL_NUMBER_ERROR, MODEL_NUMBER_RE, authorizeModelEdit } from "@/lib/modelEdits";

// PATCH { modelNumber: "1009" } sets the number; "" or null clears it.
// Admin (any model) or the 3D department (models in its queue).
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await authorizeModelEdit(params.id);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("modelNumber" in body)) {
    return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 });
  }
  const raw = body.modelNumber;
  if (raw !== null && typeof raw !== "string") {
    return NextResponse.json({ error: MODEL_NUMBER_ERROR }, { status: 400 });
  }
  const value = (raw ?? "").trim();
  if (value !== "" && !MODEL_NUMBER_RE.test(value)) {
    return NextResponse.json({ error: MODEL_NUMBER_ERROR }, { status: 400 });
  }

  const model = await prisma.productionModel.update({
    where: { id: params.id },
    data: { modelNumber: value || null },
    select: { id: true, modelNumber: true },
  });
  return NextResponse.json(model);
}
