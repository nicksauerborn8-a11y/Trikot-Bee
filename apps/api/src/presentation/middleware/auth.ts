import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '@trikot-bee/shared';
import { DomainError } from '../../domain/errors.js';
import {
  ACCESS_COOKIE_NAME,
  verifyAccessToken,
  type AccessTokenPayload,
} from '../../infrastructure/auth/tokens.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AccessTokenPayload;
  }
}

export async function optionalAuth(request: FastifyRequest): Promise<void> {
  const token = request.cookies[ACCESS_COOKIE_NAME];
  if (!token) return;
  try {
    request.authUser = await verifyAccessToken(token);
  } catch {
    // Ignore invalid/expired token on optional routes
  }
}

export async function requireAuth(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  const token = request.cookies[ACCESS_COOKIE_NAME];
  if (!token) {
    throw new DomainError('UNAUTHORIZED', 401, 'Bitte melde dich zuerst an.');
  }
  try {
    request.authUser = await verifyAccessToken(token);
  } catch {
    throw new DomainError('TOKEN_EXPIRED', 401, 'Sitzung abgelaufen. Bitte neu anmelden.');
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireAuth(request, reply);
    if (!request.authUser || !allowedRoles.includes(request.authUser.role)) {
      throw new DomainError(
        'INSUFFICIENT_ROLE',
        403,
        'Unzureichende Berechtigungen für diese Aktion.'
      );
    }
  };
}
