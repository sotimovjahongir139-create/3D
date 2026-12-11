import { promises as fs } from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";

// Images uploaded through /api/upload are stored in Postgres and referenced as
// /api/uploads/<UploadedImage.id>. Older models may still point at a file in
// public/uploads (/uploads/<file>) from before storage moved into the DB.
const DB_IMAGE_RE = /^\/api\/uploads\/([A-Za-z0-9_-]+)$/;
const LEGACY_FILE_RE = /^\/uploads\/([A-Za-z0-9._-]+)$/;

/**
 * Deletes the given models and everything that belongs to them, in one
 * database transaction: proposals, stage history (StageLog), production items
 * (with their stage dates), the models, and their uploaded images when no
 * remaining model still uses the same image. Legacy image files on disk are
 * removed only after the transaction has committed.
 *
 * Returns how many models were actually deleted (ids that don't exist are
 * ignored).
 */
export async function deleteModels(modelIds: string[]): Promise<{ deleted: number }> {
  const ids = Array.from(new Set(modelIds));

  const legacyFiles: string[] = [];

  const deleted = await prisma.$transaction(async (tx) => {
    const models = await tx.productionModel.findMany({
      where: { id: { in: ids } },
      select: { id: true, imageUrl: true },
    });
    if (models.length === 0) return 0;
    const foundIds = models.map((m) => m.id);

    const items = await tx.productionItem.findMany({ where: { modelId: { in: foundIds } }, select: { id: true } });
    const itemIds = items.map((i) => i.id);

    await tx.proposal.deleteMany({ where: { productionItemId: { in: itemIds } } });
    await tx.stageLog.deleteMany({ where: { productionItemId: { in: itemIds } } });
    await tx.productionItem.deleteMany({ where: { id: { in: itemIds } } });
    await tx.productionModel.deleteMany({ where: { id: { in: foundIds } } });

    // Only drop an image if no surviving model still points at it.
    const imageUrls = Array.from(new Set(models.map((m) => m.imageUrl).filter((u): u is string => !!u)));
    if (imageUrls.length > 0) {
      const stillUsed = await tx.productionModel.findMany({
        where: { imageUrl: { in: imageUrls } },
        select: { imageUrl: true },
      });
      const stillUsedSet = new Set(stillUsed.map((m) => m.imageUrl));
      const dbImageIds: string[] = [];
      for (const url of imageUrls) {
        if (stillUsedSet.has(url)) continue;
        const dbMatch = DB_IMAGE_RE.exec(url);
        if (dbMatch) dbImageIds.push(dbMatch[1]);
        const fileMatch = LEGACY_FILE_RE.exec(url);
        if (fileMatch) legacyFiles.push(fileMatch[1]);
      }
      if (dbImageIds.length > 0) {
        await tx.uploadedImage.deleteMany({ where: { id: { in: dbImageIds } } });
      }
    }

    return models.length;
  });

  if (legacyFiles.length > 0) {
    const uploadsDir = path.resolve(process.cwd(), "public", "uploads");
    await Promise.all(
      legacyFiles.map(async (name) => {
        const filePath = path.resolve(uploadsDir, name);
        if (path.dirname(filePath) !== uploadsDir) return; // never leave public/uploads
        await fs.unlink(filePath).catch((err: NodeJS.ErrnoException) => {
          if (err.code !== "ENOENT") console.error(`[deleteModels] could not remove ${filePath}:`, err);
        });
      })
    );
  }

  return { deleted };
}
