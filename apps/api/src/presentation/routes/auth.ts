import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { loginSchema, registerSchema } from '@trikot-bee/shared';
import {
  getUserById,
  loginUser,
  registerUser,
  revokeRefreshToken,
  rotateRefreshToken,
} from '../../application/authService.js';
import { DomainError } from '../../domain/errors.js';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from '../../infrastructure/auth/crypto.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimit } from '../middleware/rateLimit.js';
import type { AppEnv } from '../types.js';

const registerLimit = createRateLimit({ prefix: 'auth_register', max: 5, windowSec: 60 * 60 });
const loginLimit = createRateLimit({ prefix: 'auth_login', max: 10, windowSec: 15 * 60 });
const refreshLimit = createRateLimit({ prefix: 'auth_refresh', max: 30, windowSec: 15 * 60 });

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/api/v1/auth/register', registerLimit, async (c) => {
  const input = registerSchema.parse(await c.req.json());
  const config = c.get('config');
  const { user, accessToken, refreshToken } = await registerUser(c.get('db'), config, input);
  setAuthCookies(c, accessToken, refreshToken, config.cookieSecure);
  return c.json({ user }, 201);
});

authRoutes.post('/api/v1/auth/login', loginLimit, async (c) => {
  const input = loginSchema.parse(await c.req.json());
  const config = c.get('config');
  const { user, accessToken, refreshToken } = await loginUser(c.get('db'), config, input);
  setAuthCookies(c, accessToken, refreshToken, config.cookieSecure);
  return c.json({ user }, 200);
});

authRoutes.post('/api/v1/auth/refresh', refreshLimit, async (c) => {
  const config = c.get('config');
  const rawRefresh = getCookie(c, REFRESH_COOKIE_NAME);
  if (!rawRefresh) {
    clearAuthCookies(c, config.cookieSecure);
    throw new DomainError('MISSING_REFRESH_TOKEN', 401, 'Kein Refresh-Token vorhanden.');
  }
  const { user, accessToken, refreshToken } = await rotateRefreshToken(
    c.get('db'),
    config,
    rawRefresh
  );
  setAuthCookies(c, accessToken, refreshToken, config.cookieSecure);
  return c.json({ user }, 200);
});

authRoutes.post('/api/v1/auth/logout', async (c) => {
  const config = c.get('config');
  await revokeRefreshToken(c.get('db'), getCookie(c, REFRESH_COOKIE_NAME));
  clearAuthCookies(c, config.cookieSecure);
  return c.body(null, 204);
});

authRoutes.get('/api/v1/auth/me', requireAuth, async (c) => {
  const user = await getUserById(c.get('db'), c.get('authUser')!.sub);
  return c.json({ user }, 200);
});
