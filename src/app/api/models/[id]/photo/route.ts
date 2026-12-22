import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { removeImageIfUnused, storeImage } from "@/lib/storeImage";
import { PHOTO_ERRORS, PHOTO_MAX_BYTES, PHOTO_TYPES, authorizeModelEdit } from "@/lib/modelEdits";

// POST multipart { file } -> adds or replaces the model's photo. JPG, PNG or
// WEBP up to 10 MB. Admin (any model) or the 3D department (models in its
// queue). Stored like Admin uploads (UploadedImage); a replaced photo that no
// other model uses is deleted.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const { model, error } = await authorizeModelEdit(params.id);
  if (error) return error;

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || !(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: PHOTO_ERRORS.missing }, { status: 400 });
  }
  if (!PHOTO_TYPES.has(file.type)) {
    return NextResponse.json({ error: PHOTO_ERRORS.type }, { status: 400 });
  }
  if (file.size > PHOTO_MAX_BYTES) {
    return NextResponse.json({ error: PHOTO_ERRORS.size }, { status: 400 });
  }

  const input = Buffer.from(await file.arrayBuffer());
  // The browser-reported type is only a claim: check the bytes really are a
  // JPG/PNG/WEBP image before storing them.
  const meta = await sharp(input).metadata().catch(() => null);
  if (!meta || !meta.format || !["jpeg", "png", "webp"].includes(meta.format)) {
    return NextResponse.json({ error: PHOTO_ERRORS.unreadable }, { status: 400 });
  }

  try {
    const imageUrl = await storeImage(input, file.type);
    await prisma.productionModel.update({ where: { id: params.id }, data: { imageUrl } });
    if (model!.imageUrl && model!.imageUrl !== imageUrl) {
      await removeImageIfUnused(model!.imageUrl).catch((err) =>
        console.error("[photo] could not remove the replaced image:", err)
      );
    }
    return NextResponse.json({ imageUrl }, { status: 201 });
  } catch (err) {
    console.error("[photo] failed to save:", err instanceof Error ? err.stack ?? err.message : err);
    return NextResponse.json({ error: PHOTO_ERRORS.save }, { status: 500 });
  }
}
