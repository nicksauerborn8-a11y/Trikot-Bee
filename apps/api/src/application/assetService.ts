import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { UserAssetDTO, UserRole } from '@trikot-bee/shared';
import { DomainError } from '../domain/errors.js';
import { db } from '../infrastructure/db/index.js';
import { userAssets } from '../infrastructure/db/schema.js';
import { sanitizeAndOptimizeLogo } from '../infrastructure/media/imageProcessor.js';
import { buildMediaUrl, deleteObject, uploadObject } from '../infrastructure/storage/s3Client.js';

function toAssetDTO(row: typeof userAssets.$inferSelect): UserAssetDTO {
  return {
    id: row.id,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    url: buildMediaUrl(row.storageKey) ?? '',
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listUserAssets(userId: string): Promise<UserAssetDTO[]> {
  const rows = await db
    .select()
    .from(userAssets)
    .where(eq(userAssets.userId, userId))
    .orderBy(desc(userAssets.createdAt));

  return rows.map(toAssetDTO);
}

export async function uploadUserLogo(params: {
  userId: string;
  originalFilename: string;
  buffer: Buffer;
}): Promise<UserAssetDTO> {
  const sanitized = await sanitizeAndOptimizeLogo(params.buffer);
  const safeName = params.originalFilename
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 200);
  const storageKey = `logos/${params.userId}/${crypto.randomUUID()}.webp`;

  await uploadObject({
    key: storageKey,
    body: sanitized.buffer,
    contentType: sanitized.mimeType,
  });

  const [created] = await db
    .insert(userAssets)
    .values({
      userId: params.userId,
      storageKey,
      originalFilename: safeName || 'logo.webp',
      mimeType: sanitized.mimeType,
      fileSizeBytes: sanitized.sizeBytes,
    })
    .returning();

  return toAssetDTO(created!);
}

export async function deleteUserAsset(params: {
  assetId: string;
  requesterId: string;
  requesterRole: UserRole;
}): Promise<void> {
  const isModeratorOrAdmin =
    params.requesterRole === 'MODERATOR' || params.requesterRole === 'ADMIN';

  const [asset] = await db
    .select()
    .from(userAssets)
    .where(
      isModeratorOrAdmin
        ? eq(userAssets.id, params.assetId)
        : and(eq(userAssets.id, params.assetId), eq(userAssets.userId, params.requesterId))
    )
    .limit(1);

  if (!asset) {
    throw new DomainError('ASSET_NOT_FOUND', 404, 'Logo nicht gefunden oder keine Berechtigung.');
  }

  await db.delete(userAssets).where(eq(userAssets.id, asset.id));
  await deleteObject(asset.storageKey).catch(() => {
    // Non-blocking storage cleanup
  });
}
