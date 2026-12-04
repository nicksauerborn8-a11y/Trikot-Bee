import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from '../infrastructure/auth/crypto.js';

const TEST_SECRET = 'unit-test-secret-minimum-32-bytes-long';
const OTHER_SECRET = 'different-secret-minimum-32-bytes-long';

describe('crypto (WebCrypto + jose)', () => {
  it('hashes and verifies passwords with PBKDF2-SHA256 using random salts', async () => {
    const hash1 = await hashPassword('SecretPass123!');
    const hash2 = await hashPassword('SecretPass123!');

    expect(hash1.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(hash1).not.toBe(hash2);
    expect(await verifyPassword(hash1, 'SecretPass123!')).toBe(true);
    expect(await verifyPassword(hash1, 'WrongPass123!')).toBe(false);
    expect(await verifyPassword('invalid-format', 'SecretPass123!')).toBe(false);
  });

  it('computes deterministic SHA-256 hex digest for refresh tokens', async () => {
    const digestA = await hashRefreshToken('sample-refresh-token');
    const digestB = await hashRefreshToken('sample-refresh-token');
    const digestC = await hashRefreshToken('other-refresh-token');

    expect(digestA).toMatch(/^[0-9a-f]{64}$/);
    expect(digestA).toBe(digestB);
    expect(digestA).not.toBe(digestC);
  });

  it('signs and verifies HS256 access tokens and rejects tampered or wrong-secret tokens', async () => {
    const token = await signAccessToken(
      { sub: 'user-123', username: 'kicker', role: 'USER' },
      TEST_SECRET
    );

    const verified = await verifyAccessToken(token, TEST_SECRET);
    expect(verified).toEqual({
      sub: 'user-123',
      username: 'kicker',
      role: 'USER',
    });

    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tamperedSignature`;
    await expect(verifyAccessToken(tampered, TEST_SECRET)).rejects.toThrow();
    await expect(verifyAccessToken(token, OTHER_SECRET)).rejects.toThrow();
  });

  it('signs and verifies HS256 refresh tokens and rejects invalid tokens', async () => {
    const { token, expiresAt } = await signRefreshToken('user-999', TEST_SECRET);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());

    const payload = await verifyRefreshToken(token, TEST_SECRET);
    expect(payload).toEqual({ sub: 'user-999' });

    await expect(verifyRefreshToken(token, OTHER_SECRET)).rejects.toThrow();
    await expect(verifyRefreshToken('not.a.jwt', TEST_SECRET)).rejects.toThrow();
  });
});
