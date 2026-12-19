import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types.js';

const APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  const cookieSecure = c.env.COOKIE_SECURE !== 'false';
  const reqUrl = new URL(c.req.url);

  if (cookieSecure && reqUrl.protocol === 'http:') {
    reqUrl.protocol = 'https:';
    return c.redirect(reqUrl.toString(), 301);
  }

  await next();

  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (cookieSecure) {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (!c.res.headers.has('Content-Security-Policy')) {
    c.header('Content-Security-Policy', APP_CSP);
  }
};
