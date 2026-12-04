import type { FastifyInstance } from 'fastify';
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

const designIdParams = z.object({ id: z.string().uuid() });

export async function designRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/designs', { preHandler: requireAuth }, async (request) => {
    const designs = await listMyDesigns(request.authUser!.sub);
    return { designs };
  });

  app.get('/api/v1/designs/public', async () => {
    const designs = await listPublicDesigns();
    return { designs };
  });

  app.get('/api/v1/designs/:id', { preHandler: optionalAuth }, async (request) => {
    const { id } = designIdParams.parse(request.params);
    const design = await getDesignById(id, request.authUser?.sub);
    return { design };
  });

  app.post('/api/v1/designs', { preHandler: requireAuth }, async (request, reply) => {
    const input = createDesignSchema.parse(request.body);
    const design = await createDesign(request.authUser!.sub, input);
    return reply.status(201).send({ design });
  });

  app.patch('/api/v1/designs/:id', { preHandler: requireAuth }, async (request) => {
    const { id } = designIdParams.parse(request.params);
    const input = updateDesignSchema.parse(request.body);
    const design = await updateDesign(id, request.authUser!.sub, input);
    return { design };
  });

  app.delete('/api/v1/designs/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = designIdParams.parse(request.params);
    await deleteDesign(id, request.authUser!.sub);
    return reply.status(204).send();
  });
}
