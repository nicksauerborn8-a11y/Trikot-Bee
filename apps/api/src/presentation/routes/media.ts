import type { FastifyInstance } from 'fastify';
import { DomainError } from '../../domain/errors.js';
import { getObjectStream } from '../../infrastructure/storage/s3Client.js';

const ALLOWED_KEY_PREFIXES = ['logos/', 'previews/', 'contests/', 'templates/'];

export async function mediaRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/media/*', async (request, reply) => {
    const rawKey = (request.params as { '*': string })['*'];
    if (!rawKey || rawKey.includes('..') || rawKey.includes('\\')) {
      throw new DomainError('INVALID_MEDIA_KEY', 400, 'Ungültiger Medienpfad.');
    }

    const decodedKey = rawKey
      .split('/')
      .map((s) => decodeURIComponent(s))
      .join('/');

    if (!ALLOWED_KEY_PREFIXES.some((prefix) => decodedKey.startsWith(prefix))) {
      throw new DomainError('FORBIDDEN_MEDIA_KEY', 403, 'Zugriff verweigert.');
    }

    try {
      const object = await getObjectStream(decodedKey);
      reply.header('Content-Type', object.contentType);
      reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Content-Security-Policy', "default-src 'none'; sandbox");
      if (object.contentLength !== undefined) {
        reply.header('Content-Length', object.contentLength);
      }
      return reply.send(object.body);
    } catch {
      throw new DomainError('MEDIA_NOT_FOUND', 404, 'Datei nicht gefunden.');
    }
  });
}
