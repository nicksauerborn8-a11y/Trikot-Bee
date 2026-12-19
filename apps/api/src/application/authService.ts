import { and, eq, gt, isNotNull, isNull, lt, or } from 'drizzle-orm';
import type { LoginInput, RegisterInput, UserDTO } from '@trikot-bee/shared';
import { DomainError } from '../domain/errors.js';
import {
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../infrastructure/auth/crypto.js';
import type { AppDb } from '../infrastructure/db/index.js';
import { refreshTokens, users } from '../infrastructure/db/schema.js';
import type { EnvConfig } from '../infrastructure/env.js';
import { logSecurityEvent } from '../infrastructure/logging/securityLogger.js';

const DUMMY_PASSWORD_HASH =
  'pbkdf2_sha256$100000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000';

function toUserDTO(row: typeof users.$inferSelect): UserDTO {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    createdAt: row.createdAt,
  };
}

async function issueTokenPair(
  db: AppDb,
  config: EnvConfig,
  user: typeof users.$inferSelect
): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  const accessToken = await signAccessToken(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
    },
    config.jwtSecret
  );

  const { token: refreshToken, expiresAt } = await signRefreshToken(
    user.id,
    config.jwtRefreshSecret
  );

  const nowIso = new Date().toISOString();
  await db
    .delete(refreshTokens)
    .where(
      and(
        eq(refreshTokens.userId, user.id),
        or(lt(refreshTokens.expiresAt, nowIso), isNotNull(refreshTokens.revokedAt))
      )
    );

  await db.insert(refreshTokens).values({
    id: crypto.randomUUID(),
    userId: user.id,
    tokenHash: await hashRefreshToken(refreshToken),
    expiresAt: expiresAt.toISOString(),
    createdAt: nowIso,
  });

  return { accessToken, refreshToken };
}

export async function registerUser(
  db: AppDb,
  config: EnvConfig,
  input: RegisterInput
): Promise<{
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}> {
  const normalizedEmail = input.email.toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    throw new DomainError('EMAIL_TAKEN', 409, 'E-Mail-Adresse ist bereits registriert.');
  }

  const existingUsername = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, input.username))
    .limit(1);

  if (existingUsername.length > 0) {
    throw new DomainError('USERNAME_TAKEN', 409, 'Benutzername ist bereits vergeben.');
  }

  const passwordHash = await hashPassword(input.password);
  const [created] = await db
    .insert(users)
    .values({
      id: crypto.randomUUID(),
      username: input.username,
      email: normalizedEmail,
      passwordHash,
      role: 'USER',
      createdAt: new Date().toISOString(),
    })
    .returning();

  if (!created) {
    throw new DomainError('CREATE_USER_FAILED', 500, 'Account konnte nicht erstellt werden.');
  }

  const tokens = await issueTokenPair(db, config, created);
  return { user: toUserDTO(created), ...tokens };
}

export async function loginUser(
  db: AppDb,
  config: EnvConfig,
  input: LoginInput
): Promise<{
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}> {
  const normalizedEmail = input.email.toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!user) {
    // Equalize response timing for unknown emails vs wrong passwords
    await verifyPassword(DUMMY_PASSWORD_HASH, input.password);
    logSecurityEvent('AUTH_LOGIN_FAILED', { reason: 'user_not_found' });
    throw new DomainError('INVALID_CREDENTIALS', 401, 'Ungültige Zugangsdaten.');
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    logSecurityEvent('AUTH_LOGIN_FAILED', { reason: 'invalid_password', userId: user.id });
    throw new DomainError('INVALID_CREDENTIALS', 401, 'Ungültige Zugangsdaten.');
  }

  const tokens = await issueTokenPair(db, config, user);
  return { user: toUserDTO(user), ...tokens };
}

export async function rotateRefreshToken(
  db: AppDb,
  config: EnvConfig,
  rawRefreshToken: string
): Promise<{
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}> {
  let payload: { sub: string };
  try {
    payload = await verifyRefreshToken(rawRefreshToken, config.jwtRefreshSecret);
  } catch {
    throw new DomainError('INVALID_REFRESH_TOKEN', 401, 'Sitzung abgelaufen.');
  }

  const tokenHash = await hashRefreshToken(rawRefreshToken);
  const nowIso = new Date().toISOString();

  const [revoked] = await db
    .update(refreshTokens)
    .set({ revokedAt: nowIso })
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        eq(refreshTokens.userId, payload.sub),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, nowIso)
      )
    )
    .returning({ id: refreshTokens.id });

  if (!revoked) {
    throw new DomainError('INVALID_REFRESH_TOKEN', 401, 'Refresh-Token ungültig oder widerrufen.');
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1);

  if (!user) {
    throw new DomainError('USER_NOT_FOUND', 401, 'Nutzer nicht gefunden.');
  }

  const tokens = await issueTokenPair(db, config, user);
  return { user: toUserDTO(user), ...tokens };
}

export async function revokeRefreshToken(
  db: AppDb,
  rawRefreshToken: string | undefined
): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = await hashRefreshToken(rawRefreshToken);
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date().toISOString() })
    .where(eq(refreshTokens.tokenHash, tokenHash));
}

export async function getUserById(db: AppDb, userId: string): Promise<UserDTO> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new DomainError('USER_NOT_FOUND', 404, 'Nutzer nicht gefunden.');
  }
  return toUserDTO(user);
}
