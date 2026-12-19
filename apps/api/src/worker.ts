import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { createDb } from './infrastructure/db/index.js';
import { getEnvConfig, type WorkerEnv } from './infrastructure/env.js';
import { csrfProtection } from './presentation/middleware/csrf.js';
import { errorHandler } from './presentation/middleware/errorHandler.js';
import { securityHeaders } from './presentation/middleware/securityHeaders.js';
import { siteGate } from './presentation/middleware/siteGate.js';
import { assetRoutes } from './presentation/routes/assets.js';
import { authRoutes } from './presentation/routes/auth.js';
import { contestRoutes } from './presentation/routes/contests.js';
import { designRoutes } from './presentation/routes/designs.js';
import { mediaRoutes } from './presentation/routes/media.js';
import { templateRoutes } from './presentation/routes/templates.js';
import type { AppEnv } from './presentation/types.js';

const LARGE_BODY_PATHS = new Set(['/api/v1/assets/upload']);

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.onError(errorHandler);

  app.use('*', securityHeaders);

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
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'X-Requested-With'],
      maxAge: 600,
      credentials: true,
    })
  );

  app.use('/api/*', csrfProtection);

  const defaultBodyLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) =>
      c.json(
        { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Anfrage ist zu groß.' } },
        413
      ),
  });
  const largeBodyLimit = bodyLimit({
    maxSize: 10 * 1024 * 1024,
    onError: (c) =>
      c.json(
        { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Datei/Anfrage überschreitet das Limit.' } },
        413
      ),
  });
  app.use('/api/*', async (c, next) => {
    const path = c.req.path;
    if (LARGE_BODY_PATHS.has(path) || path.startsWith('/api/v1/designs')) {
      return largeBodyLimit(c, next);
    }
    return defaultBodyLimit(c, next);
  });

  app.use('*', siteGate);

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
