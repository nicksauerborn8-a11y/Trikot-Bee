import { asc, eq } from 'drizzle-orm';
import type { CreateTemplateInput, TemplateDTO } from '@trikot-bee/shared';
import { db } from '../infrastructure/db/index.js';
import { templates } from '../infrastructure/db/schema.js';
import { buildMediaUrl } from '../infrastructure/storage/s3Client.js';

function toTemplateDTO(row: typeof templates.$inferSelect): TemplateDTO {
  return {
    id: row.id,
    name: row.name,
    cut: row.cut,
    meshStorageKey: row.meshStorageKey,
    meshUrl: buildMediaUrl(row.meshStorageKey),
    normalMapKey: row.normalMapKey,
    normalMapUrl: buildMediaUrl(row.normalMapKey),
    uvZones: row.uvZones,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listActiveTemplates(): Promise<TemplateDTO[]> {
  const rows = await db
    .select()
    .from(templates)
    .where(eq(templates.isActive, true))
    .orderBy(asc(templates.createdAt));

  return rows.map(toTemplateDTO);
}

export async function createTemplate(input: CreateTemplateInput): Promise<TemplateDTO> {
  const [created] = await db
    .insert(templates)
    .values({
      name: input.name,
      cut: input.cut,
      meshStorageKey: input.meshStorageKey,
      normalMapKey: input.normalMapKey,
      uvZones: input.uvZones,
      isActive: input.isActive,
    })
    .returning();

  return toTemplateDTO(created!);
}
