import { Hono } from 'hono';
import { DomainError } from '../../domain/errors.js';
import { getObject } from '../../infrastructure/storage/r2Storage.js';
import type { AppEnv } from '../types.js';

const MEDIA_PREFIX = '/api/v1/media/';
const ALLOWED_KEY_PREFIXES = ['logos/', 'previews/', 'contests/', 'templates/'];

function inferContentType(key: string, stored?: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (stored) return stored;
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

export const mediaRoutes = new Hono<AppEnv>();

mediaRoutes.get('/api/v1/media/*', async (c) => {
  const rawKey = c.req.path.startsWith(MEDIA_PREFIX)
    ? c.req.path.slice(MEDIA_PREFIX.length)
    : '';

  if (!rawKey || rawKey.includes('..') || rawKey.includes('\\')) {
    throw new DomainError('INVALID_MEDIA_KEY', 400, 'Ungültiger Medienpfad.');
  }

  let decodedSegments: string[];
  try {
    decodedSegments = rawKey.split('/').map((s) => decodeURIComponent(s));
  } catch {
    throw new DomainError('INVALID_MEDIA_KEY', 400, 'Ungültiger Medienpfad.');
  }

  if (
    decodedSegments.some((s) => !s || s === '.' || s === '..' || s.includes('..') || s.includes('\\'))
  ) {
    throw new DomainError('INVALID_MEDIA_KEY', 400, 'Ungültiger Medienpfad.');
  }

  const decodedKey = decodedSegments.join('/');
  if (!ALLOWED_KEY_PREFIXES.some((prefix) => decodedKey.startsWith(prefix))) {
    throw new DomainError('FORBIDDEN_MEDIA_KEY', 403, 'Zugriff verweigert.');
  }

  const object = await getObject(c.env.MEDIA_BUCKET, decodedKey);
  if (!object) {
    throw new DomainError('MEDIA_NOT_FOUND', 404, 'Datei nicht gefunden.');
  }

  const headers = new Headers();
  headers.set('Content-Type', inferContentType(decodedKey, object.httpMetadata?.contentType));
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  if (object.size !== undefined) {
    headers.set('Content-Length', String(object.size));
  }

  return new Response(object.body, {
    status: 200,
    headers,
  });
});
