import { Hono } from 'hono';
import { z } from 'zod';
import {
  deleteUserAsset,
  listUserAssets,
  uploadUserLogo,
} from '../../application/assetService.js';
import { DomainError } from '../../domain/errors.js';
import { MAX_LOGO_BYTES } from '../../infrastructure/media/imageValidator.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimit } from '../middleware/rateLimit.js';
import type { AppEnv } from '../types.js';

const assetIdParams = z.object({ id: z.string().uuid() });
const uploadRateLimit = createRateLimit({ prefix: 'upload', max: 30, windowSec: 15 * 60 });

export const assetRoutes = new Hono<AppEnv>();

assetRoutes.get('/api/v1/assets', requireAuth, async (c) => {
  const assets = await listUserAssets(
    c.get('db'),
    c.get('authUser')!.sub,
    c.get('config').publicApiUrl
  );
  return c.json({ assets }, 200);
});

assetRoutes.post('/api/v1/assets/upload', requireAuth, uploadRateLimit, async (c) => {
  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File)) {
    throw new DomainError('FILE_REQUIRED', 400, 'Keine Datei im Upload gefunden.');
  }
  if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
    throw new DomainError('INVALID_FILE_SIZE', 400, 'Datei darf maximal 6 MB groß sein.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const asset = await uploadUserLogo({
    db: c.get('db'),
    bucket: c.env.MEDIA_BUCKET,
    userId: c.get('authUser')!.sub,
    originalFilename: file.name || 'logo.png',
    bytes,
    publicApiUrl: c.get('config').publicApiUrl,
  });

  return c.json({ asset }, 201);
});

assetRoutes.delete('/api/v1/assets/:id', requireAuth, async (c) => {
  const { id } = assetIdParams.parse({ id: c.req.param('id') });
  await deleteUserAsset({
    db: c.get('db'),
    bucket: c.env.MEDIA_BUCKET,
    assetId: id,
    requesterId: c.get('authUser')!.sub,
    requesterRole: c.get('authUser')!.role,
  });
  return c.body(null, 204);
});
