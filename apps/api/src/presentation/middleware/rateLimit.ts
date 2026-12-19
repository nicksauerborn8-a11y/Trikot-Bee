import type { Context, MiddlewareHandler } from 'hono';
import { getClientIp, logSecurityEvent } from '../../infrastructure/logging/securityLogger.js';
import type { AppEnv } from '../types.js';

export async function checkRateLimit(
  c: Context<AppEnv>,
  options: { prefix: string; max: number; windowSec: number }
): Promise<Response | null> {
  const ip = getClientIp(c.req.raw.headers);
  const key = `${options.prefix}:${ip}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const nextReset = nowSec + options.windowSec;

  const row = await c.env.trikot_bee_db
    .prepare(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
         reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END
       RETURNING count, reset_at`
    )
    .bind(key, nextReset, nowSec, nowSec, nextReset)
    .first<{ count: number; reset_at: number }>();

  const count = Number(row?.count ?? 1);
  const resetAt = Number(row?.reset_at ?? nextReset);
  if (count > options.max) {
    const retryAfter = Math.max(1, resetAt - nowSec);
    logSecurityEvent('RATE_LIMIT_EXCEEDED', {
      prefix: options.prefix,
      ip,
      path: c.req.path,
      count,
    });
    c.header('Retry-After', String(retryAfter));
    return c.json(
      {
        error: {
          code: 'RATE_LIMITED',
          message: 'Zu viele Versuche. Bitte kurz warten und erneut versuchen.',
        },
      },
      429
    );
  }
  return null;
}

export function createRateLimit(options: {
  prefix: string;
  max: number;
  windowSec: number;
}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const limited = await checkRateLimit(c, options);
    if (limited) return limited;
    await next();
  };
}
