import type { FastifyInstance } from 'fastify';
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
} from '../../infrastructure/auth/tokens.js';
import { requireAuth } from '../middleware/auth.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/v1/auth/register', async (request, reply) => {
    const input = registerSchema.parse(request.body);
    const { user, accessToken, refreshToken } = await registerUser(input);
    setAuthCookies(reply, accessToken, refreshToken);
    return reply.status(201).send({ user });
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const input = loginSchema.parse(request.body);
    const { user, accessToken, refreshToken } = await loginUser(input);
    setAuthCookies(reply, accessToken, refreshToken);
    return reply.send({ user });
  });

  app.post('/api/v1/auth/refresh', async (request, reply) => {
    const rawRefresh = request.cookies[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      clearAuthCookies(reply);
      throw new DomainError('MISSING_REFRESH_TOKEN', 401, 'Kein Refresh-Token vorhanden.');
    }
    const { user, accessToken, refreshToken } = await rotateRefreshToken(rawRefresh);
    setAuthCookies(reply, accessToken, refreshToken);
    return reply.send({ user });
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    await revokeRefreshToken(request.cookies[REFRESH_COOKIE_NAME]);
    clearAuthCookies(reply);
    return reply.status(204).send();
  });

  app.get('/api/v1/auth/me', { preHandler: requireAuth }, async (request) => {
    const user = await getUserById(request.authUser!.sub);
    return { user };
  });
}
