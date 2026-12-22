import sharp from "sharp";
import { prisma } from "@/lib/prisma";

// Shared by /api/upload (Admin) and /api/models/[id]/photo (3D queue):
// every image is normalized the same way and stored in Postgres
// (UploadedImage), referenced as /api/uploads/<id>.

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 85;
const DB_IMAGE_RE = /^\/api\/uploads\/([A-Za-z0-9_-]+)$/;

/**
 * Auto-orients from EXIF, caps the size and re-encodes as JPEG, then saves
 * the bytes. If sharp fails for a cosmetic reason the original (already
 * browser-renderable) bytes are stored as they are. Returns the image URL.
 */
export async function storeImage(input: Buffer, mimeType: string): Promise<string> {
  let output: Buffer = input;
  let outType = mimeType;
  try {
    output = await sharp(input)
      .rotate() // auto-orient from EXIF, then strip the orientation tag
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer();
    outType = "image/jpeg";
  } catch (err) {
    console.error(
      "[storeImage] sharp normalization failed, storing original bytes instead:",
      err instanceof Error ? err.stack ?? err.message : err
    );
  }
  const record = await prisma.uploadedImage.create({
    data: { data: new Uint8Array(output), mimeType: outType },
  });
  console.log(`[storeImage] saved ${output.length} bytes to DB as UploadedImage(${record.id})`);
  return `/api/uploads/${record.id}`;
}

/**
 * Deletes a stored image once no model points at it any more (a replaced
 * photo). Legacy /uploads/<file> paths and images still in use are left alone.
 */
export async function removeImageIfUnused(url: string | null | undefined): Promise<void> {
  const match = url ? DB_IMAGE_RE.exec(url) : null;
  if (!match) return;
  const stillUsed = await prisma.productionModel.count({ where: { imageUrl: url! } });
  if (stillUsed > 0) return;
  await prisma.uploadedImage.deleteMany({ where: { id: match[1] } });
}
