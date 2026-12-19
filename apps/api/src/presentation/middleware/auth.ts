import { eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { UserRole } from '@trikot-bee/shared';
import { DomainError } from '../../domain/errors.js';
import {
  ACCESS_COOKIE_NAME,
  verifyAccessToken,
} from '../../infrastructure/auth/crypto.js';
import { users } from '../../infrastructure/db/schema.js';
import { getClientIp, logSecurityEvent } from '../../infrastructure/logging/securityLogger.js';
import type { AppEnv } from '../types.js';

export const optionalAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, ACCESS_COOKIE_NAME);
  if (token) {
    try {
      const config = c.get('config');
      c.set('authUser', await verifyAccessToken(token, config.jwtSecret));
    } catch {
      // Ignore invalid/expired token on optional routes
    }
  }
  await next();
};

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, ACCESS_COOKIE_NAME);
  if (!token) {
    throw new DomainError('UNAUTHORIZED', 401, 'Bitte melde dich zuerst an.');
  }
  try {
    const config = c.get('config');
    c.set('authUser', await verifyAccessToken(token, config.jwtSecret));
  } catch {
    throw new DomainError('TOKEN_EXPIRED', 401, 'Sitzung abgelaufen. Bitte neu anmelden.');
  }
  await next();
};

export function requireRole(...allowedRoles: UserRole[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, ACCESS_COOKIE_NAME);
    if (!token) {
      throw new DomainError('UNAUTHORIZED', 401, 'Bitte melde dich zuerst an.');
    }
    let authUser;
    try {
      const config = c.get('config');
      authUser = await verifyAccessToken(token, config.jwtSecret);
      c.set('authUser', authUser);
    } catch {
      throw new DomainError('TOKEN_EXPIRED', 401, 'Sitzung abgelaufen. Bitte neu anmelden.');
    }

    // Re-check role in DB so demoted or deleted admins lose privileges immediately
    const [dbUser] = await c
      .get('db')
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, authUser.sub))
      .limit(1);

    if (!dbUser || !allowedRoles.includes(dbUser.role)) {
      logSecurityEvent('AUTH_ROLE_DENIED', {
        userId: authUser.sub,
        path: c.req.path,
        method: c.req.method,
        ip: getClientIp(c.req.raw.headers),
      });
      throw new DomainError(
        'INSUFFICIENT_ROLE',
        403,
        'Unzureichende Berechtigungen für diese Aktion.'
      );
    }

    c.set('authUser', { ...authUser, role: dbUser.role });
    await next();
  };
}
