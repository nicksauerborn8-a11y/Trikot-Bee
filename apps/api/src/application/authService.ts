import { and, eq, gt, isNull } from 'drizzle-orm';
import type { LoginInput, RegisterInput, UserDTO } from '@trikot-bee/shared';
import { DomainError } from '../domain/errors.js';
import {
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../infrastructure/auth/tokens.js';
import { db } from '../infrastructure/db/index.js';
import { refreshTokens, users } from '../infrastructure/db/schema.js';

function toUserDTO(row: typeof users.$inferSelect): UserDTO {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
  };
}

async function issueTokenPair(user: typeof users.$inferSelect): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  const accessToken = await signAccessToken({
    sub: user.id,
    username: user.username,
    role: user.role,
  });

  const { token: refreshToken, expiresAt } = await signRefreshToken(user.id);
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt,
  });

  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput): Promise<{
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}> {
  const normalizedEmail = input.email.toLowerCase();

  const existing = await db
    .select({ id: users.id, email: users.email, username: users.username })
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
      username: input.username,
      email: normalizedEmail,
      passwordHash,
      role: 'USER',
    })
    .returning();

  if (!created) {
    throw new DomainError('CREATE_USER_FAILED', 500, 'Account konnte nicht erstellt werden.');
  }

  const tokens = await issueTokenPair(created);
  return { user: toUserDTO(created), ...tokens };
}

export async function loginUser(input: LoginInput): Promise<{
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
    throw new DomainError('INVALID_CREDENTIALS', 401, 'Ungültige Zugangsdaten.');
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    throw new DomainError('INVALID_CREDENTIALS', 401, 'Ungültige Zugangsdaten.');
  }

  const tokens = await issueTokenPair(user);
  return { user: toUserDTO(user), ...tokens };
}

export async function rotateRefreshToken(rawRefreshToken: string): Promise<{
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}> {
  let payload: { sub: string };
  try {
    payload = await verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new DomainError('INVALID_REFRESH_TOKEN', 401, 'Sitzung abgelaufen.');
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();

  const [stored] = await db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        eq(refreshTokens.userId, payload.sub),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now)
      )
    )
    .limit(1);

  if (!stored) {
    throw new DomainError('INVALID_REFRESH_TOKEN', 401, 'Refresh-Token ungültig oder widerrufen.');
  }

  // Revoke used token (rotation)
  await db
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(eq(refreshTokens.id, stored.id));

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1);

  if (!user) {
    throw new DomainError('USER_NOT_FOUND', 401, 'Nutzer nicht gefunden.');
  }

  const tokens = await issueTokenPair(user);
  return { user: toUserDTO(user), ...tokens };
}

export async function revokeRefreshToken(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashRefreshToken(rawRefreshToken);
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(eq(refreshTokens.tokenHash, tokenHash));
}

export async function getUserById(userId: string): Promise<UserDTO> {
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
