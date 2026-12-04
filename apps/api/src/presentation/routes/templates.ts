import type { FastifyInstance } from 'fastify';
import { createTemplateSchema } from '@trikot-bee/shared';
import { createTemplate, listActiveTemplates } from '../../application/templateService.js';
import { requireRole } from '../middleware/auth.js';

export async function templateRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/templates', async () => {
    const templates = await listActiveTemplates();
    return { templates };
  });

  app.post(
    '/api/v1/templates',
    { preHandler: requireRole('ADMIN') },
    async (request, reply) => {
      const input = createTemplateSchema.parse(request.body);
      const template = await createTemplate(input);
      return reply.status(201).send({ template });
    }
  );
}
