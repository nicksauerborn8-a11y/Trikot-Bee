import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createDb } from './infrastructure/db/index.js';
import { getEnvConfig, type WorkerEnv } from './infrastructure/env.js';
import { errorHandler } from './presentation/middleware/errorHandler.js';
import { assetRoutes } from './presentation/routes/assets.js';
import { authRoutes } from './presentation/routes/auth.js';
import { contestRoutes } from './presentation/routes/contests.js';
import { designRoutes } from './presentation/routes/designs.js';
import { mediaRoutes } from './presentation/routes/media.js';
import { templateRoutes } from './presentation/routes/templates.js';
import type { AppEnv } from './presentation/types.js';

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.onError(errorHandler);

  app.use(
    '/api/*',
    cors({
      origin: (origin, c) => {
        if (!origin) return null;
        try {
          if (origin === new URL(c.req.url).origin) return origin;
        } catch {
          // Ignore malformed request URL
        }
        const publicApi = (c.env.PUBLIC_API_URL ?? '').trim();
        if (publicApi) {
          try {
            if (origin === new URL(publicApi).origin) return origin;
          } catch {
            // Ignore invalid PUBLIC_API_URL
          }
        }
        if (
          c.env.COOKIE_SECURE !== 'true' &&
          (origin === 'http://localhost:5173' || origin === 'http://127.0.0.1:5173')
        ) {
          return origin;
        }
        return null;
      },
      credentials: true,
    })
  );

  app.use('/api/*', async (c, next) => {
    c.set('db', createDb(c.env.trikot_bee_db));
    c.set('config', getEnvConfig(c.env));
    await next();
  });

  app.get('/api/v1/health', (c) =>
    c.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    })
  );

  app.route('/', authRoutes);
  app.route('/', templateRoutes);
  app.route('/', assetRoutes);
  app.route('/', designRoutes);
  app.route('/', contestRoutes);
  app.route('/', mediaRoutes);

  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.json({ error: { code: 'NOT_FOUND', message: 'Nicht gefunden.' } }, 404);
  });

  return app;
}

const app = createApp();

export default {
  fetch: (request: Request, env: WorkerEnv, ctx: ExecutionContext) =>
    app.fetch(request, env, ctx),
};
