import type { MiddlewareHandler } from 'hono';
import { getClientIp, logSecurityEvent } from '../../infrastructure/logging/securityLogger.js';
import type { AppEnv } from '../types.js';

const UNSAFE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function isAllowedOrigin(origin: string, reqUrl: string, publicApiUrl: string, cookieSecure: boolean): boolean {
  try {
    if (origin === new URL(reqUrl).origin) return true;
  } catch {
    return false;
  }
  if (publicApiUrl) {
    try {
      if (origin === new URL(publicApiUrl).origin) return true;
    } catch {
      // Ignore invalid configured URL
    }
  }
  if (!cookieSecure && (origin === 'http://localhost:5173' || origin === 'http://127.0.0.1:5173')) {
    return true;
  }
  return false;
}

export const csrfProtection: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!UNSAFE_METHODS.has(c.req.method)) {
    await next();
    return;
  }

  const secFetchSite = c.req.header('Sec-Fetch-Site');
  if (secFetchSite === 'cross-site') {
    logSecurityEvent('CSRF_FORBIDDEN', {
      reason: 'cross_site_fetch',
      path: c.req.path,
      ip: getClientIp(c.req.raw.headers),
    });
    return c.json(
      { error: { code: 'CSRF_FORBIDDEN', message: 'Anfrage aus Sicherheitsgründen blockiert.' } },
      403
    );
  }

  const publicApiUrl = (c.env.PUBLIC_API_URL ?? '').trim();
  const cookieSecure = c.env.COOKIE_SECURE !== 'false';
  const origin = c.req.header('Origin');
  if (origin) {
    if (!isAllowedOrigin(origin, c.req.url, publicApiUrl, cookieSecure)) {
      logSecurityEvent('CSRF_FORBIDDEN', {
        reason: 'origin_mismatch',
        origin,
        path: c.req.path,
        ip: getClientIp(c.req.raw.headers),
      });
      return c.json(
        { error: { code: 'CSRF_FORBIDDEN', message: 'Ungültige Anfrage-Origin.' } },
        403
      );
    }
  } else {
    const referer = c.req.header('Referer');
    if (referer) {
      let refOrigin = '';
      try {
        refOrigin = new URL(referer).origin;
      } catch {
        refOrigin = '';
      }
      if (!refOrigin || !isAllowedOrigin(refOrigin, c.req.url, publicApiUrl, cookieSecure)) {
        logSecurityEvent('CSRF_FORBIDDEN', {
          reason: 'referer_mismatch',
          path: c.req.path,
          ip: getClientIp(c.req.raw.headers),
        });
        return c.json(
          { error: { code: 'CSRF_FORBIDDEN', message: 'Ungültiger Referer.' } },
          403
        );
      }
    }
  }

  await next();
};
