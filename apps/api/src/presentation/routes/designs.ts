import { Hono } from 'hono';
import { z } from 'zod';
import { createDesignSchema, updateDesignSchema } from '@trikot-bee/shared';
import {
  createDesign,
  deleteDesign,
  getDesignById,
  listMyDesigns,
  listPublicDesigns,
  updateDesign,
} from '../../application/designService.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import type { AppEnv } from '../types.js';

const designIdParams = z.object({ id: z.string().uuid() });

export const designRoutes = new Hono<AppEnv>();

designRoutes.get('/api/v1/designs', requireAuth, async (c) => {
  const list = await listMyDesigns(
    c.get('db'),
    c.get('authUser')!.sub,
    c.get('config').publicApiUrl
  );
  return c.json({ designs: list }, 200);
});

designRoutes.get('/api/v1/designs/public', async (c) => {
  const list = await listPublicDesigns(c.get('db'), c.get('config').publicApiUrl);
  return c.json({ designs: list }, 200);
});

designRoutes.get('/api/v1/designs/:id', optionalAuth, async (c) => {
  const { id } = designIdParams.parse({ id: c.req.param('id') });
  const design = await getDesignById(
    c.get('db'),
    id,
    c.get('authUser')?.sub,
    c.get('config').publicApiUrl
  );
  return c.json({ design }, 200);
});

designRoutes.post('/api/v1/designs', requireAuth, async (c) => {
  const input = createDesignSchema.parse(await c.req.json());
  const design = await createDesign(
    c.get('db'),
    c.env.MEDIA_BUCKET,
    c.get('authUser')!.sub,
    input,
    c.get('config').publicApiUrl
  );
  return c.json({ design }, 201);
});

designRoutes.patch('/api/v1/designs/:id', requireAuth, async (c) => {
  const { id } = designIdParams.parse({ id: c.req.param('id') });
  const input = updateDesignSchema.parse(await c.req.json());
  const design = await updateDesign(
    c.get('db'),
    c.env.MEDIA_BUCKET,
    id,
    c.get('authUser')!.sub,
    input,
    c.get('config').publicApiUrl
  );
  return c.json({ design }, 200);
});

designRoutes.delete('/api/v1/designs/:id', requireAuth, async (c) => {
  const { id } = designIdParams.parse({ id: c.req.param('id') });
  await deleteDesign(c.get('db'), c.env.MEDIA_BUCKET, id, c.get('authUser')!.sub);
  return c.body(null, 204);
});
