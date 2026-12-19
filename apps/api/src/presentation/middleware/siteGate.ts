import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { siteGateUnlockSchema } from '@trikot-bee/shared';
import {
  setSiteGateCookie,
  signSiteGateToken,
  SITE_GATE_COOKIE_NAME,
  verifySiteGateToken,
  verifySitePasswordConstantTime,
} from '../../infrastructure/auth/crypto.js';
import { getEnvConfig } from '../../infrastructure/env.js';
import { getClientIp, logSecurityEvent } from '../../infrastructure/logging/securityLogger.js';
import type { AppEnv } from '../types.js';
import { checkRateLimit } from './rateLimit.js';

const SITE_GATE_LIMIT = {
  prefix: 'site_gate',
  max: 10,
  windowSec: 15 * 60,
};

function renderGateHtml(errorMessage?: string): string {
  const errorBlock = errorMessage
    ? `<p role="alert" style="margin:12px 0 0;padding:8px 12px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;border-radius:6px;font-size:12px;">${errorMessage}</p>`
    : '';
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Zugang geschützt — Trikot-Bee</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:#fafafa;color:#0a0a0a;font-family:Inter,system-ui,-apple-system,sans-serif}
    main{width:100%;max-width:360px;background:#fff;border:1px solid #e4e4e7;border-radius:12px;padding:28px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
    h1{margin:0 0 6px;font-size:16px;font-weight:700;letter-spacing:.02em}
    p.sub{margin:0 0 20px;font-size:12px;color:#52525b;line-height:1.5}
    label{display:block;margin-bottom:6px;font-size:11px;font-weight:600;color:#3f3f46}
    input{width:100%;padding:10px 12px;border:1px solid #d4d4d8;border-radius:8px;font-size:14px;outline:none}
    input:focus{border-color:#0a0a0a}
    button{margin-top:12px;width:100%;padding:10px 14px;border:0;border-radius:8px;background:#0a0a0a;color:#fff;font-size:13px;font-weight:600;cursor:pointer}
    button:hover{opacity:.9}
  </style>
</head>
<body>
  <main>
    <h1>TRIKOT-BEE</h1>
    <p class="sub">Bitte gib das Zugangspasswort ein, um fortzufahren.</p>
    <form method="POST" action="/api/v1/site-gate/unlock">
      <label for="site-password">Passwort</label>
      <input id="site-password" name="password" type="password" autocomplete="current-password" required autofocus placeholder="••••••••" />
      <button type="submit">Entsperren</button>
    </form>
    ${errorBlock}
  </main>
</body>
</html>`;
}

export const siteGate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const path = c.req.path;
  if (path === '/api/v1/health') {
    await next();
    return;
  }

  const config = getEnvConfig(c.env);
  if (!config.siteAccessPassword) {
    if (path === '/api/v1/site-gate/unlock' && c.req.method === 'POST') {
      return c.json({ unlocked: true }, 200);
    }
    await next();
    return;
  }

  if (path === '/api/v1/site-gate/unlock' && c.req.method === 'POST') {
    const limited = await checkRateLimit(c, SITE_GATE_LIMIT);
    if (limited) return limited;

    const contentType = c.req.header('Content-Type') ?? '';
    const isForm =
      contentType.includes('application/x-www-form-urlencoded') ||
      contentType.includes('multipart/form-data');

    let rawPassword = '';
    try {
      if (isForm) {
        const body = await c.req.parseBody();
        rawPassword = typeof body['password'] === 'string' ? body['password'] : '';
      } else {
        const json = await c.req.json();
        rawPassword =
          json && typeof json === 'object' && typeof (json as { password?: unknown }).password === 'string'
            ? (json as { password: string }).password
            : '';
      }
    } catch {
      rawPassword = '';
    }

    const parsed = siteGateUnlockSchema.safeParse({ password: rawPassword });
    const ok =
      parsed.success &&
      (await verifySitePasswordConstantTime(parsed.data.password, config.siteAccessPassword!));

    if (!ok) {
      logSecurityEvent('SITE_GATE_FAILED', { ip: getClientIp(c.req.raw.headers) });
      return isForm
        ? c.html(renderGateHtml('Falsches Zugangspasswort.'), 401)
        : c.json(
            { error: { code: 'INVALID_SITE_PASSWORD', message: 'Falsches Zugangspasswort.' } },
            401
          );
    }

    const token = await signSiteGateToken(config.jwtSecret);
    setSiteGateCookie(c, token, config.cookieSecure);
    logSecurityEvent('SITE_GATE_UNLOCKED', { ip: getClientIp(c.req.raw.headers) });
    return isForm ? c.redirect('/', 303) : c.json({ unlocked: true }, 200);
  }

  const gateCookie = getCookie(c, SITE_GATE_COOKIE_NAME);
  if (gateCookie && (await verifySiteGateToken(gateCookie, config.jwtSecret))) {
    await next();
    return;
  }

  if (path.startsWith('/api/')) {
    return c.json(
      { error: { code: 'SITE_LOCKED', message: 'Zugangspasswort erforderlich.' } },
      401
    );
  }
  return c.html(renderGateHtml(), 401);
};
