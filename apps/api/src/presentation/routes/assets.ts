import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  deleteUserAsset,
  listUserAssets,
  uploadUserLogo,
} from '../../application/assetService.js';
import { DomainError } from '../../domain/errors.js';
import { requireAuth } from '../middleware/auth.js';

const assetIdParams = z.object({ id: z.string().uuid() });

export async function assetRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/assets', { preHandler: requireAuth }, async (request) => {
    const assets = await listUserAssets(request.authUser!.sub);
    return { assets };
  });

  app.post('/api/v1/assets/upload', { preHandler: requireAuth }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      throw new DomainError('FILE_REQUIRED', 400, 'Keine Datei im Upload gefunden.');
    }

    const buffer = await file.toBuffer();
    const asset = await uploadUserLogo({
      userId: request.authUser!.sub,
      originalFilename: file.filename,
      buffer,
    });

    return reply.status(201).send({ asset });
  });

  app.delete('/api/v1/assets/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = assetIdParams.parse(request.params);
    await deleteUserAsset({
      assetId: id,
      requesterId: request.authUser!.sub,
      requesterRole: request.authUser!.role,
    });
    return reply.status(204).send();
  });
}
