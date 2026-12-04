import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { CreateDesignInput, DesignDTO, UpdateDesignInput } from '@trikot-bee/shared';
import { DomainError } from '../domain/errors.js';
import { db } from '../infrastructure/db/index.js';
import { designs, templates, users } from '../infrastructure/db/schema.js';
import { decodeAndOptimizePreview } from '../infrastructure/media/imageProcessor.js';
import { buildMediaUrl, deleteObject, uploadObject } from '../infrastructure/storage/s3Client.js';

function toDesignDTO(
  row: typeof designs.$inferSelect,
  username?: string
): DesignDTO {
  return {
    id: row.id,
    userId: row.userId,
    username,
    templateId: row.templateId,
    title: row.title,
    configJson: row.configJson,
    previewFrontUrl: buildMediaUrl(row.previewFrontKey),
    previewBackUrl: buildMediaUrl(row.previewBackKey),
    isPublic: row.isPublic,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

async function storePreviewIfProvided(
  userId: string,
  side: 'front' | 'back',
  dataUrl?: string
): Promise<string | undefined> {
  if (!dataUrl) return undefined;
  const webpBuffer = await decodeAndOptimizePreview(dataUrl);
  const key = `previews/${userId}/${crypto.randomUUID()}-${side}.webp`;
  await uploadObject({
    key,
    body: webpBuffer,
    contentType: 'image/webp',
  });
  return key;
}

export async function listMyDesigns(userId: string): Promise<DesignDTO[]> {
  const rows = await db
    .select()
    .from(designs)
    .where(eq(designs.userId, userId))
    .orderBy(desc(designs.updatedAt));

  return rows.map((row) => toDesignDTO(row));
}

export async function listPublicDesigns(): Promise<DesignDTO[]> {
  const rows = await db
    .select({
      design: designs,
      username: users.username,
    })
    .from(designs)
    .innerJoin(users, eq(designs.userId, users.id))
    .where(eq(designs.isPublic, true))
    .orderBy(desc(designs.updatedAt))
    .limit(60);

  return rows.map((r) => toDesignDTO(r.design, r.username));
}

export async function getDesignById(
  designId: string,
  requesterId?: string
): Promise<DesignDTO> {
  const [row] = await db
    .select({
      design: designs,
      username: users.username,
    })
    .from(designs)
    .innerJoin(users, eq(designs.userId, users.id))
    .where(eq(designs.id, designId))
    .limit(1);

  if (!row) {
    throw new DomainError('DESIGN_NOT_FOUND', 404, 'Design nicht gefunden.');
  }

  // Strict multi-tenant isolation: private drafts only readable by owner
  if (!row.design.isPublic && row.design.userId !== requesterId) {
    throw new DomainError('FORBIDDEN', 403, 'Zugriff auf privaten Entwurf verweigert.');
  }

  return toDesignDTO(row.design, row.username);
}

export async function createDesign(
  userId: string,
  input: CreateDesignInput
): Promise<DesignDTO> {
  const [tpl] = await db
    .select({ id: templates.id })
    .from(templates)
    .where(and(eq(templates.id, input.templateId), eq(templates.isActive, true)))
    .limit(1);

  if (!tpl) {
    throw new DomainError('TEMPLATE_NOT_FOUND', 404, 'Template existiert nicht oder ist inaktiv.');
  }

  const [previewFrontKey, previewBackKey] = await Promise.all([
    storePreviewIfProvided(userId, 'front', input.previewFrontDataUrl),
    storePreviewIfProvided(userId, 'back', input.previewBackDataUrl),
  ]);

  const [created] = await db
    .insert(designs)
    .values({
      userId,
      templateId: input.templateId,
      title: input.title,
      configJson: input.configJson,
      previewFrontKey: previewFrontKey ?? null,
      previewBackKey: previewBackKey ?? null,
      isPublic: input.isPublic,
    })
    .returning();

  return toDesignDTO(created!);
}

export async function updateDesign(
  designId: string,
  userId: string,
  input: UpdateDesignInput
): Promise<DesignDTO> {
  const [existing] = await db
    .select()
    .from(designs)
    .where(eq(designs.id, designId))
    .limit(1);

  if (!existing) {
    throw new DomainError('DESIGN_NOT_FOUND', 404, 'Design nicht gefunden.');
  }
  if (existing.userId !== userId) {
    throw new DomainError('FORBIDDEN', 403, 'Du kannst nur eigene Entwürfe bearbeiten.');
  }

  const [newFrontKey, newBackKey] = await Promise.all([
    storePreviewIfProvided(userId, 'front', input.previewFrontDataUrl),
    storePreviewIfProvided(userId, 'back', input.previewBackDataUrl),
  ]);

  const [updated] = await db
    .update(designs)
    .set({
      templateId: input.templateId ?? existing.templateId,
      title: input.title ?? existing.title,
      configJson: input.configJson ?? existing.configJson,
      previewFrontKey: newFrontKey ?? existing.previewFrontKey,
      previewBackKey: newBackKey ?? existing.previewBackKey,
      isPublic: input.isPublic ?? existing.isPublic,
      updatedAt: new Date(),
    })
    .where(and(eq(designs.id, designId), eq(designs.userId, userId)))
    .returning();

  return toDesignDTO(updated!);
}

export async function deleteDesign(designId: string, userId: string): Promise<void> {
  const [existing] = await db
    .select()
    .from(designs)
    .where(and(eq(designs.id, designId), eq(designs.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new DomainError('DESIGN_NOT_FOUND', 404, 'Entwurf nicht gefunden.');
  }

  await db.delete(designs).where(eq(designs.id, designId));

  if (existing.previewFrontKey) {
    await deleteObject(existing.previewFrontKey).catch(() => {});
  }
  if (existing.previewBackKey) {
    await deleteObject(existing.previewBackKey).catch(() => {});
  }
}
