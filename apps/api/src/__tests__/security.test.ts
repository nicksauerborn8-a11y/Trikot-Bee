import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN_CONFIG } from '@trikot-bee/shared';
import { createApp } from '../worker.js';
import {
  createTestEnv,
  makeWebpVp8lBytes,
  toDataUrl,
} from './testHelpers.js';

function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')!]
        : [];
  for (const header of setCookies) {
    const pair = header.split(';')[0];
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    out[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
  }
  return out;
}

function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

describe('Security Controls & Site Gate', () => {
  it('locks HTML and API behind site gate, rate-limits wrong passwords, and unlocks with HttpOnly cookie', async () => {
    const { env } = createTestEnv({
      seed: true,
      siteAccessPassword: 'TestGatePassword!',
      cookieSecure: true,
    });
    const app = createApp();

    // Unauthenticated HTML request gets gate page (401), never app bundle
    const htmlRes = await app.request('https://trikot-bee.example/', {}, env);
    expect(htmlRes.status).toBe(401);
    const html = await htmlRes.text();
    expect(html).toContain('type="password"');
    expect(html).toContain('action="/api/v1/site-gate/unlock"');

    // Unauthenticated API request gets 401 SITE_LOCKED
    const apiRes = await app.request('https://trikot-bee.example/api/v1/contests', {}, env);
    expect(apiRes.status).toBe(401);
    expect(((await apiRes.json()) as { error: { code: string } }).error.code).toBe('SITE_LOCKED');

    // Health remains accessible
    const healthRes = await app.request('https://trikot-bee.example/api/v1/health', {}, env);
    expect(healthRes.status).toBe(200);

    // 10 wrong attempts -> 401, 11th -> 429 + Retry-After
    for (let i = 0; i < 10; i++) {
      const wrong = await app.request(
        'https://trikot-bee.example/api/v1/site-gate/unlock',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '198.51.100.7',
          },
          body: JSON.stringify({ password: 'wrong' }),
        },
        env
      );
      expect(wrong.status).toBe(401);
    }
    const blocked = await app.request(
      'https://trikot-bee.example/api/v1/site-gate/unlock',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.7',
        },
        body: JSON.stringify({ password: 'TestGatePassword!' }),
      },
      env
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBeTruthy();

    // Correct password from another IP unlocks with HttpOnly; Secure; SameSite=Lax cookie
    const unlock = await app.request(
      'https://trikot-bee.example/api/v1/site-gate/unlock',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.8',
        },
        body: JSON.stringify({ password: 'TestGatePassword!' }),
      },
      env
    );
    expect(unlock.status).toBe(200);
    const setCookie = unlock.headers.get('Set-Cookie') ?? '';
    expect(setCookie).toContain('tb_site_gate=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');

    const gateCookies = extractCookies(unlock);
    const unlockedApi = await app.request(
      'https://trikot-bee.example/api/v1/contests',
      { headers: { Cookie: cookieHeader(gateCookies) } },
      env
    );
    expect(unlockedApi.status).toBe(200);
  });

  it('sets security headers and enforces HTTPS redirect when COOKIE_SECURE=true', async () => {
    const { env } = createTestEnv({ cookieSecure: true });
    const app = createApp();

    const httpRes = await app.request('http://trikot-bee.example/api/v1/health', {}, env);
    expect(httpRes.status).toBe(301);
    expect(httpRes.headers.get('Location')).toBe('https://trikot-bee.example/api/v1/health');

    const httpsRes = await app.request('https://trikot-bee.example/api/v1/health', {}, env);
    expect(httpsRes.status).toBe(200);
    expect(httpsRes.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(httpsRes.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
    expect(httpsRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(httpsRes.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(httpsRes.headers.get('X-Frame-Options')).toBe('DENY');
    expect(httpsRes.headers.get('Permissions-Policy')).toContain('camera=()');
  });

  it('blocks CSRF cross-site mutations and rejects foreign CORS origins', async () => {
    const { env } = createTestEnv({ seed: true, cookieSecure: true });
    const app = createApp();

    const crossOrigin = await app.request(
      'https://trikot-bee.example/api/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        body: JSON.stringify({ email: 'admin@trikot-bee.local', password: 'wrong' }),
      },
      env
    );
    expect(crossOrigin.status).toBe(403);
    expect(crossOrigin.headers.get('Access-Control-Allow-Origin')).toBeNull();

    const crossSiteFetch = await app.request(
      'https://trikot-bee.example/api/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Sec-Fetch-Site': 'cross-site',
        },
        body: JSON.stringify({ email: 'admin@trikot-bee.local', password: 'wrong' }),
      },
      env
    );
    expect(crossSiteFetch.status).toBe(403);
  });

  it('rate-limits login brute-force attempts and rejects oversized auth bodies', async () => {
    const { env } = createTestEnv({ seed: true });
    const app = createApp();

    const huge = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.de', password: 'x'.repeat(120 * 1024) }),
      },
      env
    );
    expect(huge.status).toBe(413);

    for (let i = 0; i < 10; i++) {
      const res = await app.request(
        '/api/v1/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.9',
          },
          body: JSON.stringify({ email: 'admin@trikot-bee.local', password: 'wrong' }),
        },
        env
      );
      expect(res.status).toBe(401);
    }

    const limited = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.9',
        },
        body: JSON.stringify({ email: 'admin@trikot-bee.local', password: 'wrong' }),
      },
      env
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
  });

  it('immediately revokes admin access after DB demotion and rejects malicious assetUrl schemes', async () => {
    const { env, sqlite } = createTestEnv({ seed: true });
    const app = createApp();

    const loginRes = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@trikot-bee.local', password: 'Admin1234!' }),
      },
      env
    );
    const adminCookies = extractCookies(loginRes);

    const templatesRes = await app.request('/api/v1/templates', {}, env);
    const templateId = ((await templatesRes.json()) as { templates: Array<{ id: string }> })
      .templates[0]!.id;

    // Malicious external URL / javascript scheme rejected in design config
    for (const badUrl of ['https://evil.test/track.png', 'javascript:alert(1)']) {
      const badRes = await app.request(
        '/api/v1/designs',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
          body: JSON.stringify({
            templateId,
            title: 'Bad URL Kit',
            configJson: {
              ...DEFAULT_DESIGN_CONFIG,
              customOverlay: { assetUrl: badUrl },
            },
          }),
        },
        env
      );
      expect(badRes.status).toBe(400);
    }

    // Demote admin in DB -> still-valid Access JWT immediately gets 403
    sqlite
      .prepare('UPDATE users SET role = ? WHERE email = ?')
      .run('USER', 'admin@trikot-bee.local');

    const denied = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Should Fail',
          description: 'Demoted admin must be blocked immediately.',
          submissionStart: new Date().toISOString(),
          votingStart: new Date(Date.now() + 86_400_000).toISOString(),
          votingEnd: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        }),
      },
      env
    );
    expect(denied.status).toBe(403);
  });

  it('resets active tournament cleanly when a participating submission is deleted', async () => {
    const { env } = createTestEnv({ seed: true });
    const app = createApp();

    const templatesRes = await app.request('/api/v1/templates', {}, env);
    const templateId = ((await templatesRes.json()) as { templates: Array<{ id: string }> })
      .templates[0]!.id;

    const adminLogin = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@trikot-bee.local', password: 'Admin1234!' }),
      },
      env
    );
    const adminCookies = extractCookies(adminLogin);

    const contestRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Tournament Delete Cup',
          description: 'Ensures deleting a jersey clears active tournament cleanly.',
          submissionStart: new Date(Date.now() - 60_000).toISOString(),
          votingStart: new Date(Date.now() + 86_400_000).toISOString(),
          votingEnd: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        }),
      },
      env
    );
    const { contest } = (await contestRes.json()) as { contest: { id: string } };

    const makeSub = async (email: string, username: string) => {
      const reg = await app.request(
        '/api/v1/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, username, password: 'Password123!' }),
        },
        env
      );
      const cookies = extractCookies(reg);
      const dRes = await app.request(
        '/api/v1/designs',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(cookies) },
          body: JSON.stringify({
            templateId,
            title: `Kit ${username}`,
            configJson: DEFAULT_DESIGN_CONFIG,
            previewFrontDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
            previewBackDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
          }),
        },
        env
      );
      const { design } = (await dRes.json()) as { design: { id: string } };
      const sRes = await app.request(
        `/api/v1/contests/${contest.id}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(cookies) },
          body: JSON.stringify({ designId: design.id }),
        },
        env
      );
      return ((await sRes.json()) as { submission: { id: string } }).submission.id;
    };

    const subA = await makeSub('td1@example.com', 'td1');
    await makeSub('td2@example.com', 'td2');

    const startRes = await app.request(
      `/api/v1/contests/${contest.id}/tournament/start`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(startRes.status).toBe(200);

    const delRes = await app.request(
      `/api/v1/contests/${contest.id}/submissions/${subA}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(delRes.status).toBe(204);

    const detailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const detail = (await detailRes.json()) as {
      contest: { tournament: unknown; spotlight: unknown };
      submissions: unknown[];
    };
    expect(detail.contest.tournament).toBeNull();
    expect(detail.contest.spotlight).toBeNull();
    expect(detail.submissions).toHaveLength(1);
  });
});
