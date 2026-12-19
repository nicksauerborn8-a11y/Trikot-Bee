import type { Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '@trikot-bee/shared';

export const ACCESS_COOKIE_NAME = 'tb_access';
export const REFRESH_COOKIE_NAME = 'tb_refresh';
export const SITE_GATE_COOKIE_NAME = 'tb_site_gate';

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 14 * 24 * 60 * 60;
const SITE_GATE_TTL_SECONDS = 7 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 100_000;
const textEncoder = new TextEncoder();

export interface AccessTokenPayload {
  sub: string;
  username: string;
  role: UserRole;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

async function derivePbkdf2Bits(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2Bits(plain, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

export async function verifyPassword(storedHash: string, plain: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;

  const iterations = Number.parseInt(parts[1]!, 10);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 100_000) {
    return false;
  }

  const salt = hexToBytes(parts[2]!);
  const expected = hexToBytes(parts[3]!);
  if (!salt || !expected) return false;

  const derived = await derivePbkdf2Bits(plain, salt, iterations);
  return constantTimeEqual(derived, expected);
}

export async function hashRefreshToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(token));
  return bytesToHex(new Uint8Array(digest));
}

export async function signAccessToken(
  payload: AccessTokenPayload,
  secret: string
): Promise<string> {
  return new SignJWT({
    username: payload.username,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(textEncoder.encode(secret));
}

export async function verifyAccessToken(
  token: string,
  secret: string
): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, textEncoder.encode(secret), {
    algorithms: ['HS256'],
  });
  if (!payload.sub || typeof payload.username !== 'string' || typeof payload.role !== 'string') {
    throw new Error('Malformed token payload');
  }
  return {
    sub: payload.sub,
    username: payload.username,
    role: payload.role as UserRole,
  };
}

export async function signRefreshToken(
  userId: string,
  secret: string
): Promise<{ token: string; expiresAt: Date }> {
  const token = await new SignJWT({ jti: crypto.randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TTL_SECONDS}s`)
    .sign(textEncoder.encode(secret));

  return {
    token,
    expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
  };
}

export async function verifyRefreshToken(
  token: string,
  secret: string
): Promise<{ sub: string }> {
  const { payload } = await jwtVerify(token, textEncoder.encode(secret), {
    algorithms: ['HS256'],
  });
  if (!payload.sub) {
    throw new Error('Malformed refresh token');
  }
  return { sub: payload.sub };
}

export function setAuthCookies(
  c: Context,
  accessToken: string,
  refreshToken: string,
  cookieSecure: boolean
): void {
  setCookie(c, ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: cookieSecure,
    path: '/',
    maxAge: ACCESS_TTL_SECONDS,
  });

  setCookie(c, REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: cookieSecure,
    path: '/api/v1/auth',
    maxAge: REFRESH_TTL_SECONDS,
  });
}

export function clearAuthCookies(c: Context, cookieSecure: boolean): void {
  deleteCookie(c, ACCESS_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure: cookieSecure,
  });
  deleteCookie(c, REFRESH_COOKIE_NAME, {
    path: '/api/v1/auth',
    httpOnly: true,
    sameSite: 'Lax',
    secure: cookieSecure,
  });
}

export async function verifySitePasswordConstantTime(
  input: string,
  expected: string
): Promise<boolean> {
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(input)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(expected)),
  ]);
  return constantTimeEqual(new Uint8Array(a), new Uint8Array(b));
}

export async function signSiteGateToken(jwtSecret: string): Promise<string> {
  return new SignJWT({ gate: true })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SITE_GATE_TTL_SECONDS}s`)
    .sign(textEncoder.encode(`${jwtSecret}:site-gate`));
}

export async function verifySiteGateToken(token: string, jwtSecret: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, textEncoder.encode(`${jwtSecret}:site-gate`), {
      algorithms: ['HS256'],
    });
    return payload.gate === true;
  } catch {
    return false;
  }
}

export function setSiteGateCookie(c: Context, token: string, cookieSecure: boolean): void {
  setCookie(c, SITE_GATE_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: cookieSecure,
    path: '/',
    maxAge: SITE_GATE_TTL_SECONDS,
  });
}
