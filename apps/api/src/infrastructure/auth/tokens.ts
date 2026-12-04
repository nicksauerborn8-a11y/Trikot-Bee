import argon2 from 'argon2';
import crypto from 'node:crypto';
import type { FastifyReply } from 'fastify';
import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '@trikot-bee/shared';
import { env } from '../env.js';

export const ACCESS_COOKIE_NAME = 'tb_access';
export const REFRESH_COOKIE_NAME = 'tb_refresh';

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days

const accessKey = new TextEncoder().encode(env.JWT_SECRET);
const refreshKey = new TextEncoder().encode(env.JWT_REFRESH_SECRET);

export interface AccessTokenPayload {
  sub: string;
  username: string;
  role: UserRole;
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return argon2.verify(hash, plain);
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new SignJWT({
    username: payload.username,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(accessKey);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, accessKey);
  if (!payload.sub || typeof payload.username !== 'string' || typeof payload.role !== 'string') {
    throw new Error('Malformed token payload');
  }
  return {
    sub: payload.sub,
    username: payload.username,
    role: payload.role as UserRole,
  };
}

export async function signRefreshToken(userId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const jti = crypto.randomUUID();
  const token = await new SignJWT({ jti })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TTL_SECONDS}s`)
    .sign(refreshKey);

  return {
    token,
    expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
  };
}

export async function verifyRefreshToken(token: string): Promise<{ sub: string }> {
  const { payload } = await jwtVerify(token, refreshKey);
  if (!payload.sub) {
    throw new Error('Malformed refresh token');
  }
  return { sub: payload.sub };
}

export function setAuthCookies(
  reply: FastifyReply,
  accessToken: string,
  refreshToken: string
): void {
  reply.setCookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
    maxAge: ACCESS_TTL_SECONDS,
  });

  reply.setCookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api/v1/auth',
    maxAge: REFRESH_TTL_SECONDS,
  });
}

export function clearAuthCookies(reply: FastifyReply): void {
  reply.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
  reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
}
