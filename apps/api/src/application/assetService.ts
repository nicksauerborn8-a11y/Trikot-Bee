import { and, desc, eq } from 'drizzle-orm';
import type { UserAssetDTO, UserRole } from '@trikot-bee/shared';
import { DomainError } from '../domain/errors.js';
import type { AppDb } from '../infrastructure/db/index.js';
import { userAssets } from '../infrastructure/db/schema.js';
import { validateUploadedLogo } from '../infrastructure/media/imageValidator.js';
import {
  buildMediaUrl,
  deleteObject,
  uploadObject,
} from '../infrastructure/storage/r2Storage.js';

function toAssetDTO(row: typeof userAssets.$inferSelect, publicApiUrl: string): UserAssetDTO {
  return {
    id: row.id,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    url: buildMediaUrl(row.storageKey, publicApiUrl) ?? '',
    createdAt: row.createdAt,
  };
}

export async function listUserAssets(
  db: AppDb,
  userId: string,
  publicApiUrl = ''
): Promise<UserAssetDTO[]> {
  const rows = await db
    .select()
    .from(userAssets)
    .where(eq(userAssets.userId, userId))
    .orderBy(desc(userAssets.createdAt));

  return rows.map((row) => toAssetDTO(row, publicApiUrl));
}

export async function uploadUserLogo(params: {
  db: AppDb;
  bucket: R2Bucket;
  userId: string;
  originalFilename: string;
  bytes: Uint8Array;
  publicApiUrl?: string;
}): Promise<UserAssetDTO> {
  const validated = validateUploadedLogo(params.bytes);
  const safeName = params.originalFilename
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 200);
  const storageKey = `logos/${params.userId}/${crypto.randomUUID()}.${validated.ext}`;

  await uploadObject(params.bucket, {
    key: storageKey,
    body: params.bytes,
    contentType: validated.mimeType,
  });

  const [created] = await params.db
    .insert(userAssets)
    .values({
      id: crypto.randomUUID(),
      userId: params.userId,
      storageKey,
      originalFilename: safeName || `logo.${validated.ext}`,
      mimeType: validated.mimeType,
      fileSizeBytes: validated.sizeBytes,
      createdAt: new Date().toISOString(),
    })
    .returning();

  return toAssetDTO(created!, params.publicApiUrl ?? '');
}

export async function deleteUserAsset(params: {
  db: AppDb;
  bucket: R2Bucket;
  assetId: string;
  requesterId: string;
  requesterRole: UserRole;
}): Promise<void> {
  const isModeratorOrAdmin =
    params.requesterRole === 'MODERATOR' || params.requesterRole === 'ADMIN';

  const [asset] = await params.db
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

  await params.db.delete(userAssets).where(eq(userAssets.id, asset.id));
  await deleteObject(params.bucket, asset.storageKey).catch(() => {
    // Non-blocking storage cleanup
  });
}
