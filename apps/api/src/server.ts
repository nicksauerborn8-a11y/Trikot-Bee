import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { runMigrations } from './infrastructure/db/migrate.js';
import { seedDatabase } from './infrastructure/db/seed.js';
import { env } from './infrastructure/env.js';
import { ensureBucketExists } from './infrastructure/storage/s3Client.js';
import { errorHandler } from './presentation/middleware/errorHandler.js';
import { assetRoutes } from './presentation/routes/assets.js';
import { authRoutes } from './presentation/routes/auth.js';
import { contestRoutes } from './presentation/routes/contests.js';
import { designRoutes } from './presentation/routes/designs.js';
import { mediaRoutes } from './presentation/routes/media.js';
import { templateRoutes } from './presentation/routes/templates.js';

async function buildServer() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
    bodyLimit: 8 * 1024 * 1024, // Allows front+back WebP snapshot payloads
  });

  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  });

  await app.register(cookie);

  await app.register(multipart, {
    limits: {
      files: 1,
      fileSize: 2 * 1024 * 1024, // Strictly 2 MB max per spec
    },
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  app.setErrorHandler(errorHandler);

  app.get('/api/v1/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  await app.register(authRoutes);
  await app.register(templateRoutes);
  await app.register(assetRoutes);
  await app.register(designRoutes);
  await app.register(contestRoutes);
  await app.register(mediaRoutes);

  return app;
}

async function start() {
  try {
    await runMigrations();
    await seedDatabase();
    await ensureBucketExists();

    const app = await buildServer();
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`Trikot-Bee API listening on http://${env.HOST}:${env.PORT}`);
  } catch (err) {
    console.error('Failed to start Trikot-Bee API:', err);
    process.exit(1);
  }
}

start();
