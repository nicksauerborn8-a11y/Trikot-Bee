import { asc, eq } from 'drizzle-orm';
import type { CreateTemplateInput, TemplateDTO } from '@trikot-bee/shared';
import type { AppDb } from '../infrastructure/db/index.js';
import { templates } from '../infrastructure/db/schema.js';
import { buildMediaUrl } from '../infrastructure/storage/r2Storage.js';

function toTemplateDTO(row: typeof templates.$inferSelect, publicApiUrl: string): TemplateDTO {
  return {
    id: row.id,
    name: row.name,
    cut: row.cut,
    meshStorageKey: row.meshStorageKey,
    meshUrl: buildMediaUrl(row.meshStorageKey, publicApiUrl),
    normalMapKey: row.normalMapKey,
    normalMapUrl: buildMediaUrl(row.normalMapKey, publicApiUrl),
    uvZones: row.uvZones,
    isActive: row.isActive,
    createdAt: row.createdAt,
  };
}

export async function listActiveTemplates(
  db: AppDb,
  publicApiUrl = ''
): Promise<TemplateDTO[]> {
  const rows = await db
    .select()
    .from(templates)
    .where(eq(templates.isActive, true))
    .orderBy(asc(templates.createdAt));

  return rows.map((row) => toTemplateDTO(row, publicApiUrl));
}

export async function createTemplate(
  db: AppDb,
  input: CreateTemplateInput,
  publicApiUrl = ''
): Promise<TemplateDTO> {
  const [created] = await db
    .insert(templates)
    .values({
      id: crypto.randomUUID(),
      name: input.name,
      cut: input.cut,
      meshStorageKey: input.meshStorageKey,
      normalMapKey: input.normalMapKey,
      uvZones: input.uvZones,
      isActive: input.isActive,
      createdAt: new Date().toISOString(),
    })
    .returning();

  return toTemplateDTO(created!, publicApiUrl);
}
