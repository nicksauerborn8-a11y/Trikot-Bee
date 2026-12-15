import { and, desc, eq } from 'drizzle-orm';
import {
  getContestPhase,
  type CreateDesignInput,
  type DesignDTO,
  type UpdateDesignInput,
} from '@trikot-bee/shared';
import { DomainError } from '../domain/errors.js';
import type { AppDb } from '../infrastructure/db/index.js';
import { contests, contestSubmissions, designs, templates, users } from '../infrastructure/db/schema.js';
import { validatePreviewDataUrl } from '../infrastructure/media/imageValidator.js';
import {
  buildMediaUrl,
  deleteObject,
  getObject,
  uploadObject,
} from '../infrastructure/storage/r2Storage.js';

function toDesignDTO(
  row: typeof designs.$inferSelect,
  publicApiUrl = '',
  username?: string
): DesignDTO {
  return {
    id: row.id,
    userId: row.userId,
    username,
    templateId: row.templateId,
    title: row.title,
    configJson: row.configJson,
    previewFrontUrl: buildMediaUrl(row.previewFrontKey, publicApiUrl),
    previewBackUrl: buildMediaUrl(row.previewBackKey, publicApiUrl),
    isPublic: row.isPublic,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

async function storePreviewIfProvided(
  bucket: R2Bucket,
  userId: string,
  side: 'front' | 'back',
  dataUrl?: string
): Promise<string | undefined> {
  if (!dataUrl) return undefined;
  const validated = validatePreviewDataUrl(dataUrl);
  const key = `previews/${userId}/${crypto.randomUUID()}-${side}.${validated.ext}`;
  await uploadObject(bucket, {
    key,
    body: validated.bytes,
    contentType: validated.mimeType,
  });
  return key;
}

export async function listMyDesigns(
  db: AppDb,
  userId: string,
  publicApiUrl = ''
): Promise<DesignDTO[]> {
  const rows = await db
    .select()
    .from(designs)
    .where(eq(designs.userId, userId))
    .orderBy(desc(designs.updatedAt));

  return rows.map((row) => toDesignDTO(row, publicApiUrl));
}

export async function listPublicDesigns(
  db: AppDb,
  publicApiUrl = ''
): Promise<DesignDTO[]> {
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

  return rows.map((r) => toDesignDTO(r.design, publicApiUrl, r.username));
}

export async function getDesignById(
  db: AppDb,
  designId: string,
  requesterId?: string,
  publicApiUrl = ''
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

  if (!row.design.isPublic && row.design.userId !== requesterId) {
    throw new DomainError('FORBIDDEN', 403, 'Zugriff auf privaten Entwurf verweigert.');
  }

  return toDesignDTO(row.design, publicApiUrl, row.username);
}

export async function createDesign(
  db: AppDb,
  bucket: R2Bucket,
  userId: string,
  input: CreateDesignInput,
  publicApiUrl = ''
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
    storePreviewIfProvided(bucket, userId, 'front', input.previewFrontDataUrl),
    storePreviewIfProvided(bucket, userId, 'back', input.previewBackDataUrl),
  ]);

  const nowIso = new Date().toISOString();
  const [created] = await db
    .insert(designs)
    .values({
      id: crypto.randomUUID(),
      userId,
      templateId: input.templateId,
      title: input.title,
      configJson: input.configJson,
      previewFrontKey: previewFrontKey ?? null,
      previewBackKey: previewBackKey ?? null,
      isPublic: input.isPublic,
      updatedAt: nowIso,
      createdAt: nowIso,
    })
    .returning();

  return toDesignDTO(created!, publicApiUrl);
}

export async function updateDesign(
  db: AppDb,
  bucket: R2Bucket,
  designId: string,
  userId: string,
  input: UpdateDesignInput,
  publicApiUrl = ''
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
    storePreviewIfProvided(bucket, userId, 'front', input.previewFrontDataUrl),
    storePreviewIfProvided(bucket, userId, 'back', input.previewBackDataUrl),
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
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(designs.id, designId), eq(designs.userId, userId)))
    .returning();

  if (newFrontKey && existing.previewFrontKey) {
    await deleteObject(bucket, existing.previewFrontKey).catch(() => {});
  }
  if (newBackKey && existing.previewBackKey) {
    await deleteObject(bucket, existing.previewBackKey).catch(() => {});
  }

  // Keep active SUBMISSION-phase contest entries in sync when the designer updates their draft
  const linkedSubs = await db
    .select({
      submission: contestSubmissions,
      submissionStart: contests.submissionStart,
      votingStart: contests.votingStart,
      votingEnd: contests.votingEnd,
    })
    .from(contestSubmissions)
    .innerJoin(contests, eq(contestSubmissions.contestId, contests.id))
    .where(eq(contestSubmissions.sourceDesignId, designId));

  const now = new Date();
  for (const row of linkedSubs) {
    const phase = getContestPhase(
      {
        submissionStart: row.submissionStart,
        votingStart: row.votingStart,
        votingEnd: row.votingEnd,
      },
      now
    );
    if (phase !== 'SUBMISSION') continue;

    let syncedFrontKey: string | undefined;
    let syncedBackKey: string | undefined;

    if (newFrontKey) {
      const src = await getObject(bucket, newFrontKey);
      if (src) {
        const ext = newFrontKey.endsWith('.png') ? 'png' : 'webp';
        const clonedKey = `contests/${row.submission.contestId}/frozen-${crypto.randomUUID()}-front.${ext}`;
        await uploadObject(bucket, {
          key: clonedKey,
          body: await src.arrayBuffer(),
          contentType: src.httpMetadata?.contentType ?? (ext === 'png' ? 'image/png' : 'image/webp'),
        });
        syncedFrontKey = clonedKey;
      }
    }
    if (newBackKey) {
      const src = await getObject(bucket, newBackKey);
      if (src) {
        const ext = newBackKey.endsWith('.png') ? 'png' : 'webp';
        const clonedKey = `contests/${row.submission.contestId}/frozen-${crypto.randomUUID()}-back.${ext}`;
        await uploadObject(bucket, {
          key: clonedKey,
          body: await src.arrayBuffer(),
          contentType: src.httpMetadata?.contentType ?? (ext === 'png' ? 'image/png' : 'image/webp'),
        });
        syncedBackKey = clonedKey;
      }
    }

    await db
      .update(contestSubmissions)
      .set({
        title: updated!.title,
        frozenConfigJson: structuredClone(updated!.configJson),
        ...(syncedFrontKey ? { frozenPreviewFrontKey: syncedFrontKey } : {}),
        ...(syncedBackKey ? { frozenPreviewBackKey: syncedBackKey } : {}),
      })
      .where(eq(contestSubmissions.id, row.submission.id));

    if (syncedFrontKey && row.submission.frozenPreviewFrontKey) {
      await deleteObject(bucket, row.submission.frozenPreviewFrontKey).catch(() => {});
    }
    if (syncedBackKey && row.submission.frozenPreviewBackKey) {
      await deleteObject(bucket, row.submission.frozenPreviewBackKey).catch(() => {});
    }
  }

  return toDesignDTO(updated!, publicApiUrl);
}

export async function deleteDesign(
  db: AppDb,
  bucket: R2Bucket,
  designId: string,
  userId: string
): Promise<void> {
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
    await deleteObject(bucket, existing.previewFrontKey).catch(() => {});
  }
  if (existing.previewBackKey) {
    await deleteObject(bucket, existing.previewBackKey).catch(() => {});
  }
}
