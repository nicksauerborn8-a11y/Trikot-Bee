import { Hono } from 'hono';
import { createTemplateSchema } from '@trikot-bee/shared';
import { createTemplate, listActiveTemplates } from '../../application/templateService.js';
import { requireRole } from '../middleware/auth.js';
import type { AppEnv } from '../types.js';

export const templateRoutes = new Hono<AppEnv>();

templateRoutes.get('/api/v1/templates', async (c) => {
  const list = await listActiveTemplates(c.get('db'), c.get('config').publicApiUrl);
  return c.json({ templates: list }, 200);
});

templateRoutes.post('/api/v1/templates', requireRole('ADMIN'), async (c) => {
  const input = createTemplateSchema.parse(await c.req.json());
  const template = await createTemplate(
    c.get('db'),
    input,
    c.get('config').publicApiUrl
  );
  return c.json({ template }, 201);
});
