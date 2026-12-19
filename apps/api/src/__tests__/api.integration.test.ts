import { DEFAULT_DESIGN_CONFIG, DEFAULT_UV_ZONES } from '@trikot-bee/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../worker.js';
import {
  createTestEnv,
  makePngBytes,
  makeWebpVp8lBytes,
  toDataUrl,
} from './testHelpers.js';

function extractCookies(res: Response): Record<string, string> {
  const map: Record<string, string> = {};
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  const rawList = headers.getSetCookie
    ? headers.getSetCookie()
    : res.headers.get('set-cookie')
      ? [res.headers.get('set-cookie')!]
      : [];

  for (const raw of rawList) {
    const [pair] = raw.split(';');
    if (!pair) continue;
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (val) {
      map[name] = val;
    } else {
      delete map[name];
    }
  }
  return map;
}

function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

describe('API Integration (Hono + D1 + R2)', () => {
  it('returns healthy status on /api/v1/health', async () => {
    const { env } = createTestEnv();
    const app = createApp();

    const res = await app.request('/api/v1/health', {}, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; timestamp: string };
    expect(body.status).toBe('ok');
    expect(typeof body.timestamp).toBe('string');
  });

  it('handles full auth lifecycle including seeded admin login, refresh rotation, and logout', async () => {
    const { env } = createTestEnv({ seed: true });
    const app = createApp();

    // Seeded admin login
    const adminLogin = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@trikot-bee.local',
          password: 'Admin1234!',
        }),
      },
      env
    );
    expect(adminLogin.status).toBe(200);
    const adminJson = (await adminLogin.json()) as { user: { role: string; email: string } };
    expect(adminJson.user.role).toBe('ADMIN');

    // Register a new user
    const regRes = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'designer1',
          email: 'designer1@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    expect(regRes.status).toBe(201);
    const cookies = extractCookies(regRes);
    expect(cookies.tb_access).toBeTruthy();
    expect(cookies.tb_refresh).toBeTruthy();

    // /auth/me
    const meRes = await app.request(
      '/api/v1/auth/me',
      { headers: { Cookie: cookieHeader(cookies) } },
      env
    );
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { user: { username: string } };
    expect(meJson.user.username).toBe('designer1');

    // Refresh rotation
    const refreshRes = await app.request(
      '/api/v1/auth/refresh',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(cookies) },
      },
      env
    );
    expect(refreshRes.status).toBe(200);
    const rotatedCookies = extractCookies(refreshRes);
    expect(rotatedCookies.tb_refresh).toBeTruthy();
    expect(rotatedCookies.tb_refresh).not.toBe(cookies.tb_refresh);

    // Reusing old refresh token must fail
    const replayRes = await app.request(
      '/api/v1/auth/refresh',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(cookies) },
      },
      env
    );
    expect(replayRes.status).toBe(401);

    // Logout revokes token
    const logoutRes = await app.request(
      '/api/v1/auth/logout',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(rotatedCookies) },
      },
      env
    );
    expect(logoutRes.status).toBe(204);

    const postLogoutRefresh = await app.request(
      '/api/v1/auth/refresh',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(rotatedCookies) },
      },
      env
    );
    expect(postLogoutRefresh.status).toBe(401);
  });

  it('lists 5 seeded templates with 7 UV zones and restricts template creation to ADMIN', async () => {
    const { env } = createTestEnv({ seed: true });
    const app = createApp();

    const listRes = await app.request('/api/v1/templates', {}, env);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      templates: Array<{ id: string; uvZones: Record<string, unknown> }>;
    };
    expect(listBody.templates).toHaveLength(5);
    expect(Object.keys(listBody.templates[0]!.uvZones)).toEqual(
      expect.arrayContaining([
        'chest_left',
        'chest_center',
        'chest_right',
        'sleeve_left',
        'sleeve_right',
        'neck_back',
        'back_lower',
      ])
    );

    // Register normal USER -> 403 on POST /templates
    const userReg = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'plainuser',
          email: 'plain@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const userCookies = extractCookies(userReg);

    const userPost = await app.request(
      '/api/v1/templates',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(userCookies),
        },
        body: JSON.stringify({
          name: 'Custom Cut',
          cut: 'set-in',
          meshStorageKey: 'templates/custom.glb',
          normalMapKey: 'procedural://fabric-mesh-normal',
          uvZones: DEFAULT_UV_ZONES,
        }),
      },
      env
    );
    expect(userPost.status).toBe(403);

    // Login as ADMIN -> 201 on POST /templates
    const adminLogin = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@trikot-bee.local',
          password: 'Admin1234!',
        }),
      },
      env
    );
    const adminCookies = extractCookies(adminLogin);

    const adminPost = await app.request(
      '/api/v1/templates',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(adminCookies),
        },
        body: JSON.stringify({
          name: 'Custom Cut',
          cut: 'set-in',
          meshStorageKey: 'templates/custom.glb',
          normalMapKey: 'procedural://fabric-mesh-normal',
          uvZones: DEFAULT_UV_ZONES,
        }),
      },
      env
    );
    expect(adminPost.status).toBe(201);
  });

  it('uploads/deletes logos in R2+D1, serves media with sandbox CSP, blocks traversal/SVG, and serves .glb MIME', async () => {
    const { env, r2Store } = createTestEnv({ seed: true });
    const app = createApp();

    const reg = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'logomaker',
          email: 'logos@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const cookies = extractCookies(reg);

    // Upload valid PNG
    const formPng = new FormData();
    const pngBytes = makePngBytes(128, 128);
    formPng.append(
      'file',
      new File([pngBytes.slice().buffer], 'crest.png', { type: 'image/png' })
    );
    const uploadRes = await app.request(
      '/api/v1/assets/upload',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(cookies) },
        body: formPng,
      },
      env
    );
    expect(uploadRes.status).toBe(201);
    const { asset } = (await uploadRes.json()) as {
      asset: { id: string; url: string; mimeType: string };
    };
    expect(asset.mimeType).toBe('image/png');
    expect(asset.url).toMatch(/^\/api\/v1\/media\/logos\//);
    expect(r2Store.size).toBe(1);

    // Fetch uploaded logo via /api/v1/media/*
    const mediaRes = await app.request(asset.url, {}, env);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
    expect(mediaRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

    // Upload valid WebP & list assets
    const formWebp = new FormData();
    const webpBytes = makeWebpVp8lBytes(96, 96);
    formWebp.append(
      'file',
      new File([webpBytes.slice().buffer], 'badge.webp', { type: 'image/webp' })
    );
    const webpUploadRes = await app.request(
      '/api/v1/assets/upload',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(cookies) },
        body: formWebp,
      },
      env
    );
    expect(webpUploadRes.status).toBe(201);
    const listAssetsRes = await app.request(
      '/api/v1/assets',
      { headers: { Cookie: cookieHeader(cookies) } },
      env
    );
    expect(listAssetsRes.status).toBe(200);
    expect(((await listAssetsRes.json()) as { assets: unknown[] }).assets).toHaveLength(2);

    // Reject SVG upload
    const formSvg = new FormData();
    formSvg.append(
      'file',
      new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'bad.svg', {
        type: 'image/svg+xml',
      })
    );
    const svgRes = await app.request(
      '/api/v1/assets/upload',
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(cookies) },
        body: formSvg,
      },
      env
    );
    expect(svgRes.status).toBe(400);

    // Path traversal blocked
    const traversalRes = await app.request('/api/v1/media/logos/..%2Fsecret.txt', {}, env);
    expect(traversalRes.status).toBe(400);

    // .glb MIME from templates/
    await env.MEDIA_BUCKET.put('templates/jersey.glb', new Uint8Array([0x67, 0x6c, 0x54, 0x46]));
    const glbRes = await app.request('/api/v1/media/templates/jersey.glb', {}, env);
    expect(glbRes.status).toBe(200);
    expect(glbRes.headers.get('Content-Type')).toBe('model/gltf-binary');

    // Delete asset cleans D1 & R2
    const delRes = await app.request(
      `/api/v1/assets/${asset.id}`,
      {
        method: 'DELETE',
        headers: { Cookie: cookieHeader(cookies) },
      },
      env
    );
    expect(delRes.status).toBe(204);
    const afterDelMedia = await app.request(asset.url, {}, env);
    expect(afterDelMedia.status).toBe(404);
  });

  it('creates, isolates, updates, lists publicly, and deletes designs with R2 cleanup', async () => {
    const { env, r2Store } = createTestEnv({ seed: true });
    const app = createApp();

    const tplRes = await app.request('/api/v1/templates', {}, env);
    const { templates } = (await tplRes.json()) as { templates: Array<{ id: string }> };
    const templateId = templates[0]!.id;

    const regA = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'usera',
          email: 'usera@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const cookiesA = extractCookies(regA);

    const regB = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'userb',
          email: 'userb@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const cookiesB = extractCookies(regB);

    const frontDataUrl = toDataUrl('image/webp', makeWebpVp8lBytes(300, 400));
    const backDataUrl = toDataUrl('image/webp', makeWebpVp8lBytes(300, 400));

    const createRes = await app.request(
      '/api/v1/designs',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookiesA),
        },
        body: JSON.stringify({
          templateId,
          title: 'Private Draft',
          configJson: DEFAULT_DESIGN_CONFIG,
          previewFrontDataUrl: frontDataUrl,
          previewBackDataUrl: backDataUrl,
          isPublic: false,
        }),
      },
      env
    );
    expect(createRes.status).toBe(201);
    const { design } = (await createRes.json()) as {
      design: {
        id: string;
        previewFrontUrl: string | null;
        previewBackUrl: string | null;
        isPublic: boolean;
      };
    };
    expect(design.previewFrontUrl).toMatch(/^\/api\/v1\/media\/previews\//);
    expect(design.previewBackUrl).toMatch(/^\/api\/v1\/media\/previews\//);
    expect(r2Store.size).toBe(2);

    // Private isolation: User B cannot read or patch User A's private draft
    const forbiddenGet = await app.request(
      `/api/v1/designs/${design.id}`,
      { headers: { Cookie: cookieHeader(cookiesB) } },
      env
    );
    expect(forbiddenGet.status).toBe(403);

    const forbiddenPatch = await app.request(
      `/api/v1/designs/${design.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookiesB),
        },
        body: JSON.stringify({ title: 'Hacked' }),
      },
      env
    );
    expect(forbiddenPatch.status).toBe(403);

    // Public list excludes private draft
    const pubBefore = await app.request('/api/v1/designs/public', {}, env);
    expect(((await pubBefore.json()) as { designs: unknown[] }).designs).toHaveLength(0);

    // Patch to public
    const patchRes = await app.request(
      `/api/v1/designs/${design.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookiesA),
        },
        body: JSON.stringify({ title: 'Public Kit', isPublic: true }),
      },
      env
    );
    expect(patchRes.status).toBe(200);

    const pubAfter = await app.request('/api/v1/designs/public', {}, env);
    const pubDesigns = ((await pubAfter.json()) as { designs: Array<{ title: string }> }).designs;
    expect(pubDesigns).toHaveLength(1);
    expect(pubDesigns[0]!.title).toBe('Public Kit');

    // Delete cleans R2
    const delRes = await app.request(
      `/api/v1/designs/${design.id}`,
      {
        method: 'DELETE',
        headers: { Cookie: cookieHeader(cookiesA) },
      },
      env
    );
    expect(delRes.status).toBe(204);
    expect(r2Store.size).toBe(0);
  });

  it('enforces contest submission freezing, self-vote prevention, atomic vote limits, duplicate votes, and leaderboard ranking', async () => {
    const { env, sqlite, r2Store } = createTestEnv({ seed: true });
    const app = createApp();

    const tplRes = await app.request('/api/v1/templates', {}, env);
    const templateId = ((await tplRes.json()) as { templates: Array<{ id: string }> }).templates[0]!.id;

    const adminLogin = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@trikot-bee.local',
          password: 'Admin1234!',
        }),
      },
      env
    );
    const adminCookies = extractCookies(adminLogin);

    const registerUser = async (username: string) => {
      const res = await app.request(
        '/api/v1/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            email: `${username}@example.com`,
            password: 'Password123!',
          }),
        },
        env
      );
      return extractCookies(res);
    };

    const cookies1 = await registerUser('player1');
    const cookies2 = await registerUser('player2');
    const cookies3 = await registerUser('voter3');

    // Regular user cannot create contest -> 403
    const now = Date.now();
    const day = 86_400_000;
    const forbiddenContest = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies1),
        },
        body: JSON.stringify({
          title: 'Unauthorized Cup',
          description: 'Regular users cannot create contests.',
          submissionStart: new Date(now - day).toISOString(),
          votingStart: new Date(now + day).toISOString(),
          votingEnd: new Date(now + 2 * day).toISOString(),
          maxVotesPerUser: 1,
          allowSelfVote: false,
        }),
      },
      env
    );
    expect(forbiddenContest.status).toBe(403);

    // Create contest currently in SUBMISSION phase
    const contestRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(adminCookies),
        },
        body: JSON.stringify({
          title: 'Derby Cup',
          description: 'Best jersey wins the derby cup!',
          submissionStart: new Date(now - day).toISOString(),
          votingStart: new Date(now + day).toISOString(),
          votingEnd: new Date(now + 2 * day).toISOString(),
          maxVotesPerUser: 1,
          allowSelfVote: false,
        }),
      },
      env
    );
    expect(contestRes.status).toBe(201);
    const { contest } = (await contestRes.json()) as { contest: { id: string } };

    const createDesignFor = async (cookies: Record<string, string>, title: string, baseColor: string) => {
      const res = await app.request(
        '/api/v1/designs',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeader(cookies),
          },
          body: JSON.stringify({
            templateId,
            title,
            configJson: { ...DEFAULT_DESIGN_CONFIG, baseColor },
            previewFrontDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(200, 200)),
            previewBackDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(200, 200)),
            isPublic: false,
          }),
        },
        env
      );
      return ((await res.json()) as { design: { id: string } }).design.id;
    };

    const design1Id = await createDesignFor(cookies1, 'Kit One', '#111111');
    const design2Id = await createDesignFor(cookies2, 'Kit Two', '#FFFFFF');

    // Submit both
    const sub1Res = await app.request(
      `/api/v1/contests/${contest.id}/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies1),
        },
        body: JSON.stringify({ designId: design1Id }),
      },
      env
    );
    expect(sub1Res.status).toBe(201);
    const { submission: sub1 } = (await sub1Res.json()) as {
      submission: { id: string; frozenPreviewFrontUrl: string; frozenConfigJson: { baseColor: string } };
    };
    expect(sub1.frozenPreviewFrontUrl).toMatch(/^\/api\/v1\/media\/contests\//);

    // Duplicate submission -> 409 and MUST NOT leak orphaned R2 objects
    const r2SizeBeforeDup = r2Store.size;
    const dupSubRes = await app.request(
      `/api/v1/contests/${contest.id}/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies1),
        },
        body: JSON.stringify({ designId: design1Id }),
      },
      env
    );
    expect(dupSubRes.status).toBe(409);
    expect(r2Store.size).toBe(r2SizeBeforeDup);

    // Mutate original design during SUBMISSION -> active contest entry syncs to #DC2626
    await app.request(
      `/api/v1/designs/${design1Id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies1),
        },
        body: JSON.stringify({
          configJson: { ...DEFAULT_DESIGN_CONFIG, baseColor: '#DC2626' },
        }),
      },
      env
    );

    const syncedDetailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const syncedDetail = (await syncedDetailRes.json()) as {
      submissions: Array<{ id: string; frozenConfigJson: { baseColor: string } }>;
    };
    expect(syncedDetail.submissions.find((s) => s.id === sub1.id)!.frozenConfigJson.baseColor).toBe(
      '#DC2626'
    );

    const sub2Res = await app.request(
      `/api/v1/contests/${contest.id}/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies2),
        },
        body: JSON.stringify({ designId: design2Id }),
      },
      env
    );
    expect(sub2Res.status).toBe(201);
    const { submission: sub2 } = (await sub2Res.json()) as { submission: { id: string } };

    // Transition contest into VOTING phase
    sqlite
      .prepare('UPDATE contests SET submission_start = ?, voting_start = ?, voting_end = ? WHERE id = ?')
      .run(
        new Date(now - 2 * day).toISOString(),
        new Date(now - day).toISOString(),
        new Date(now + day).toISOString(),
        contest.id
      );

    // Inflated vote weight (>1) rejected by schema -> 400
    const inflatedVote = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies3),
        },
        body: JSON.stringify({ submissionId: sub2.id, weight: 3 }),
      },
      env
    );
    expect(inflatedVote.status).toBe(400);

    // Self-vote forbidden -> 403
    const selfVote = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies1),
        },
        body: JSON.stringify({ submissionId: sub1.id, weight: 1 }),
      },
      env
    );
    expect(selfVote.status).toBe(403);

    // Voter3 votes for sub2 (weight 1) -> 201
    const vote1 = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies3),
        },
        body: JSON.stringify({ submissionId: sub2.id, weight: 1 }),
      },
      env
    );
    expect(vote1.status).toBe(201);

    // Voter3 already used maxVotesPerUser=1 -> 409 VOTE_LIMIT_EXCEEDED
    const overLimitVote = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies3),
        },
        body: JSON.stringify({ submissionId: sub1.id, weight: 1 }),
      },
      env
    );
    expect(overLimitVote.status).toBe(409);

    // Increase maxVotesPerUser to 3 so we can verify DUPLICATE_VOTE 409
    sqlite.prepare('UPDATE contests SET max_votes_per_user = 3 WHERE id = ?').run(contest.id);
    const dupVote = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies3),
        },
        body: JSON.stringify({ submissionId: sub2.id, weight: 1 }),
      },
      env
    );
    expect(dupVote.status).toBe(409);

    // Admin also votes for sub2, Player2 votes for sub1 -> sub2 has 2 pts, sub1 has 1 pt
    const adminVote = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(adminCookies),
        },
        body: JSON.stringify({ submissionId: sub2.id, weight: 1 }),
      },
      env
    );
    expect(adminVote.status).toBe(201);

    const vote2 = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies2),
        },
        body: JSON.stringify({ submissionId: sub1.id, weight: 1 }),
      },
      env
    );
    expect(vote2.status).toBe(201);

    // Leaderboard ranking + frozen snapshot verification
    const lbRes = await app.request(`/api/v1/contests/${contest.id}/leaderboard`, {}, env);
    expect(lbRes.status).toBe(200);
    const lb = (await lbRes.json()) as {
      phase: string;
      entries: Array<{ rank: number; submissionId: string; totalPoints: number }>;
    };
    expect(lb.phase).toBe('VOTING');
    expect(lb.entries[0]!.submissionId).toBe(sub2.id);
    expect(lb.entries[0]!.totalPoints).toBe(2);
    expect(lb.entries[0]!.rank).toBe(1);
    expect(lb.entries[1]!.submissionId).toBe(sub1.id);
    expect(lb.entries[1]!.totalPoints).toBe(1);
    expect(lb.entries[1]!.rank).toBe(2);

    // Mutate original design AFTER VOTING started -> frozen snapshot stays #DC2626
    await app.request(
      `/api/v1/designs/${design1Id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader(cookies1),
        },
        body: JSON.stringify({
          configJson: { ...DEFAULT_DESIGN_CONFIG, baseColor: '#10B981' },
        }),
      },
      env
    );

    // Check contest detail confirms frozen config stayed #DC2626 during VOTING
    const detailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const detail = (await detailRes.json()) as {
      submissions: Array<{ id: string; frozenConfigJson: { baseColor: string } }>;
    };
    const frozenSub1 = detail.submissions.find((s) => s.id === sub1.id)!;
    expect(frozenSub1.frozenConfigJson.baseColor).toBe('#DC2626');
  });

  it('supports moderator/admin contest PATCH, validates merged schedule, enforces role permissions, and cascades DELETE to D1 and R2', async () => {
    const { env, sqlite, r2Store } = createTestEnv({ seed: true });
    const app = createApp();

    const tplRes = await app.request('/api/v1/templates', {}, env);
    const templateId = ((await tplRes.json()) as { templates: Array<{ id: string }> }).templates[0]!.id;

    const loginAs = async (email: string, password: string) => {
      const res = await app.request(
        '/api/v1/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        },
        env
      );
      return extractCookies(res);
    };

    const registerAndLogin = async (username: string, role: 'USER' | 'MODERATOR' = 'USER') => {
      await app.request(
        '/api/v1/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            email: `${username}@example.com`,
            password: 'Password123!',
          }),
        },
        env
      );
      if (role !== 'USER') {
        sqlite.prepare('UPDATE users SET role = ? WHERE username = ?').run(role, username);
      }
      return loginAs(`${username}@example.com`, 'Password123!');
    };

    const adminCookies = await loginAs('admin@trikot-bee.local', 'Admin1234!');
    const modCookies = await registerAndLogin('moduser', 'MODERATOR');
    const userCookies = await registerAndLogin('plainvoter', 'USER');

    const now = Date.now();
    const day = 86_400_000;
    const subStart = new Date(now - day).toISOString();
    const voteStart = new Date(now + day).toISOString();
    const voteEnd = new Date(now + 3 * day).toISOString();

    // Regular USER gets 403 on POST
    const userCreateRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(userCookies) },
        body: JSON.stringify({
          title: 'Blocked Cup',
          description: 'Regular user should be forbidden.',
          submissionStart: subStart,
          votingStart: voteStart,
          votingEnd: voteEnd,
        }),
      },
      env
    );
    expect(userCreateRes.status).toBe(403);

    // Admin creates contest
    const createRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Original Cup',
          description: 'Initial contest description.',
          requiredTemplateId: null,
          submissionStart: subStart,
          votingStart: voteStart,
          votingEnd: voteEnd,
          maxVotesPerUser: 2,
          allowSelfVote: false,
        }),
      },
      env
    );
    expect(createRes.status).toBe(201);
    const { contest } = (await createRes.json()) as { contest: { id: string } };

    // Create a design, submit it, and cast a vote (after shifting to voting phase temporarily or allow via direct vote row)
    const designRes = await app.request(
      '/api/v1/designs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(userCookies) },
        body: JSON.stringify({
          templateId,
          title: 'Submission Kit',
          configJson: DEFAULT_DESIGN_CONFIG,
          previewFrontDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
          previewBackDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
          isPublic: false,
        }),
      },
      env
    );
    const designId = ((await designRes.json()) as { design: { id: string } }).design.id;

    const subRes = await app.request(
      `/api/v1/contests/${contest.id}/submit`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(userCookies) },
        body: JSON.stringify({ designId }),
      },
      env
    );
    expect(subRes.status).toBe(201);
    const subId = ((await subRes.json()) as { submission: { id: string } }).submission.id;

    // Insert a vote row to verify D1 cascade on delete
    sqlite
      .prepare(
        'INSERT INTO contest_votes (id, contest_id, submission_id, voter_id, weight) VALUES (?, ?, ?, ?, ?)'
      )
      .run(crypto.randomUUID(), contest.id, subId, sqlite.prepare('SELECT id FROM users WHERE username = ?').get('moduser')!.id as string, 1);

    // 2 design previews + 2 frozen contest snapshots in R2
    expect(r2Store.size).toBe(4);

    // Regular USER gets 403 on PATCH and DELETE
    const userPatchRes = await app.request(
      `/api/v1/contests/${contest.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(userCookies) },
        body: JSON.stringify({ title: 'Hacked Title' }),
      },
      env
    );
    expect(userPatchRes.status).toBe(403);

    const userDelRes = await app.request(
      `/api/v1/contests/${contest.id}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(userCookies) } },
      env
    );
    expect(userDelRes.status).toBe(403);

    // Moderator gets 403 on DELETE
    const modDelRes = await app.request(
      `/api/v1/contests/${contest.id}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(modCookies) } },
      env
    );
    expect(modDelRes.status).toBe(403);

    // Moderator PATCH updates fields and returns 200 { contest } with submissionCount
    const newSubStart = new Date(now - 2 * day).toISOString();
    const newVoteStart = new Date(now + 2 * day).toISOString();
    const newVoteEnd = new Date(now + 4 * day).toISOString();
    const modPatchRes = await app.request(
      `/api/v1/contests/${contest.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(modCookies) },
        body: JSON.stringify({
          title: 'Updated Mod Cup',
          description: 'Updated description by moderator.',
          submissionStart: newSubStart,
          votingStart: newVoteStart,
          votingEnd: newVoteEnd,
          maxVotesPerUser: 5,
          allowSelfVote: true,
          requiredTemplateId: templateId,
        }),
      },
      env
    );
    expect(modPatchRes.status).toBe(200);
    const modPatchJson = (await modPatchRes.json()) as {
      contest: {
        title: string;
        description: string;
        submissionStart: string;
        votingStart: string;
        votingEnd: string;
        maxVotesPerUser: number;
        allowSelfVote: boolean;
        requiredTemplateId: string | null;
        submissionCount: number;
      };
    };
    expect(modPatchJson.contest).toMatchObject({
      title: 'Updated Mod Cup',
      description: 'Updated description by moderator.',
      submissionStart: newSubStart,
      votingStart: newVoteStart,
      votingEnd: newVoteEnd,
      maxVotesPerUser: 5,
      allowSelfVote: true,
      requiredTemplateId: templateId,
      submissionCount: 1,
    });

    // Admin PATCH can clear requiredTemplateId back to null
    const adminPatchRes = await app.request(
      `/api/v1/contests/${contest.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ requiredTemplateId: null }),
      },
      env
    );
    expect(adminPatchRes.status).toBe(200);
    const adminPatchJson = (await adminPatchRes.json()) as {
      contest: { requiredTemplateId: string | null };
    };
    expect(adminPatchJson.contest.requiredTemplateId).toBeNull();

    // Invalid merged schedule: votingStart <= submissionStart -> 400
    const badStartMerge = await app.request(
      `/api/v1/contests/${contest.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ votingStart: newSubStart }),
      },
      env
    );
    expect(badStartMerge.status).toBe(400);

    // Invalid merged schedule: votingEnd <= votingStart -> 400
    const badEndMerge = await app.request(
      `/api/v1/contests/${contest.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ votingEnd: newVoteStart }),
      },
      env
    );
    expect(badEndMerge.status).toBe(400);

    // Unknown contest id -> 404 on PATCH & DELETE
    const missingId = crypto.randomUUID();
    const missingPatch = await app.request(
      `/api/v1/contests/${missingId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ title: 'Ghost Contest' }),
      },
      env
    );
    expect(missingPatch.status).toBe(404);

    const missingDel = await app.request(
      `/api/v1/contests/${missingId}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(missingDel.status).toBe(404);

    // Admin DELETE returns 204, removes contest + cascaded submissions/votes, and deletes frozen R2 snapshots
    const delRes = await app.request(
      `/api/v1/contests/${contest.id}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(delRes.status).toBe(204);

    const afterGet = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    expect(afterGet.status).toBe(404);

    const subCountRow = sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM contest_submissions WHERE contest_id = ?')
      .get(contest.id) as { cnt: number };
    expect(subCountRow.cnt).toBe(0);

    const voteCountRow = sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM contest_votes WHERE contest_id = ?')
      .get(contest.id) as { cnt: number };
    expect(voteCountRow.cnt).toBe(0);

    // Only the user's 2 original design previews remain in R2; frozen contest snapshots are deleted
    expect(r2Store.size).toBe(2);
    expect(Array.from(r2Store.keys()).some((k) => k.startsWith(`contests/${contest.id}/`))).toBe(false);
  });

  it('allows admin/moderator to manually start UPCOMING contests into SUBMISSION and advance SUBMISSION into VOTING via POST /start', async () => {
    const { env, sqlite } = createTestEnv({ seed: true });
    const app = createApp();

    const loginAs = async (email: string, password: string) => {
      const res = await app.request(
        '/api/v1/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        },
        env
      );
      return extractCookies(res);
    };

    const adminCookies = await loginAs('admin@trikot-bee.local', 'Admin1234!');

    await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'starteruser',
          email: 'starteruser@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const userCookies = await loginAs('starteruser@example.com', 'Password123!');

    const now = Date.now();
    const day = 86_400_000;

    // Create an UPCOMING contest (starts in 5 days)
    const createRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Manual Start Cup',
          description: 'Admin starts this contest manually.',
          submissionStart: new Date(now + 5 * day).toISOString(),
          votingStart: new Date(now + 12 * day).toISOString(),
          votingEnd: new Date(now + 19 * day).toISOString(),
          maxVotesPerUser: 3,
          allowSelfVote: false,
        }),
      },
      env
    );
    expect(createRes.status).toBe(201);
    const { contest } = (await createRes.json()) as {
      contest: { id: string; phase: string };
    };
    expect(contest.phase).toBe('UPCOMING');

    // Regular user cannot manually start contest -> 403
    const forbiddenStart = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(userCookies) },
      },
      env
    );
    expect(forbiddenStart.status).toBe(403);

    // Admin manually starts UPCOMING contest -> immediately transitions to SUBMISSION
    const startSubRes = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ targetPhase: 'SUBMISSION' }),
      },
      env
    );
    expect(startSubRes.status).toBe(200);
    const startedSub = (await startSubRes.json()) as {
      contest: { phase: string; submissionStart: string; votingStart: string; votingEnd: string };
    };
    expect(startedSub.contest.phase).toBe('SUBMISSION');
    expect(new Date(startedSub.contest.submissionStart).getTime()).toBeLessThan(
      new Date(startedSub.contest.votingStart).getTime()
    );
    expect(new Date(startedSub.contest.votingStart).getTime()).toBeLessThan(
      new Date(startedSub.contest.votingEnd).getTime()
    );

    // Admin manually starts VOTING phase directly from SUBMISSION
    const startVoteRes = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ targetPhase: 'VOTING' }),
      },
      env
    );
    expect(startVoteRes.status).toBe(200);
    const startedVote = (await startVoteRes.json()) as {
      contest: { phase: string; submissionStart: string; votingStart: string; votingEnd: string };
    };
    expect(startedVote.contest.phase).toBe('VOTING');
    expect(new Date(startedVote.contest.submissionStart).getTime()).toBeLessThan(
      new Date(startedVote.contest.votingStart).getTime()
    );

    // Calling /start again while already VOTING returns 409
    const dupVoteStart = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(adminCookies) },
      },
      env
    );
    expect(dupVoteStart.status).toBe(409);

    // Mark contest CLOSED and verify admin can restart it into SUBMISSION
    sqlite
      .prepare('UPDATE contests SET submission_start = ?, voting_start = ?, voting_end = ? WHERE id = ?')
      .run(
        new Date(now - 10 * day).toISOString(),
        new Date(now - 5 * day).toISOString(),
        new Date(now - 1 * day).toISOString(),
        contest.id
      );

    const restartRes = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { Cookie: cookieHeader(adminCookies) },
      },
      env
    );
    expect(restartRes.status).toBe(200);
    const restarted = (await restartRes.json()) as { contest: { phase: string } };
    expect(restarted.contest.phase).toBe('SUBMISSION');

    // Malformed JSON body on /start returns 400 (never 500)
    const badJsonStart = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: '{invalid-json',
      },
      env
    );
    expect(badJsonStart.status).toBe(400);
  });

  it('locks down CORS to same-origin/configured origin and atomically rotates refresh tokens once', async () => {
    const { env } = createTestEnv({ seed: true });
    const app = createApp();

    const evilCors = await app.request(
      '/api/v1/health',
      { headers: { Origin: 'https://evil.example' } },
      env
    );
    expect(evilCors.headers.get('Access-Control-Allow-Origin')).toBeNull();

    const sameOriginCors = await app.request(
      '/api/v1/health',
      { headers: { Origin: 'http://localhost' } },
      env
    );
    expect(sameOriginCors.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost');

    const reg = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'concurrent_user',
          email: 'concurrent@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const cookies = extractCookies(reg);

    // Concurrent refresh with same token: only one may succeed
    const [r1, r2] = await Promise.all([
      app.request('/api/v1/auth/refresh', { method: 'POST', headers: { Cookie: cookieHeader(cookies) } }, env),
      app.request('/api/v1/auth/refresh', { method: 'POST', headers: { Cookie: cookieHeader(cookies) } }, env),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('auto-imports all eligible designs into a contest and broadcasts per-jersey countdown spotlights to all viewers', async () => {
    const { env, r2Store } = createTestEnv({ seed: true });
    const app = createApp();

    const tplRes = await app.request('/api/v1/templates', {}, env);
    const templateId = ((await tplRes.json()) as { templates: Array<{ id: string }> }).templates[0]!.id;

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

    const registerAndDesign = async (username: string, title: string, baseColor: string) => {
      const reg = await app.request(
        '/api/v1/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            email: `${username}@example.com`,
            password: 'Password123!',
          }),
        },
        env
      );
      const cookies = extractCookies(reg);
      const designRes = await app.request(
        '/api/v1/designs',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(cookies) },
          body: JSON.stringify({
            templateId,
            title,
            configJson: { ...DEFAULT_DESIGN_CONFIG, baseColor },
            previewFrontDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(200, 200)),
            previewBackDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(200, 200)),
            isPublic: username !== 'private1',
          }),
        },
        env
      );
      expect(designRes.status).toBe(201);
      return cookies;
    };

    const user1Cookies = await registerAndDesign('auto1', 'Weihnachts-Home', '#B91C1C');
    await registerAndDesign('auto2', 'Weihnachts-Away', '#065F46');
    await registerAndDesign('private1', 'Privat-Entwurf', '#1E3A8A');

    const now = Date.now();
    const day = 86_400_000;
    const contestRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Xmas Auto Cup',
          description: 'Auto import and spotlight countdown test.',
          submissionStart: new Date(now - day).toISOString(),
          votingStart: new Date(now + day).toISOString(),
          votingEnd: new Date(now + 2 * day).toISOString(),
          maxVotesPerUser: 3,
          allowSelfVote: false,
        }),
      },
      env
    );
    const { contest } = (await contestRes.json()) as { contest: { id: string } };

    // Normal USER forbidden -> 403
    const forbiddenAuto = await app.request(
      `/api/v1/contests/${contest.id}/auto-import`,
      { method: 'POST', headers: { Cookie: cookieHeader(user1Cookies) } },
      env
    );
    expect(forbiddenAuto.status).toBe(403);

    const forbiddenSpotlight = await app.request(
      `/api/v1/contests/${contest.id}/spotlight`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(user1Cookies) },
        body: JSON.stringify({ submissionId: null, durationSec: 30 }),
      },
      env
    );
    expect(forbiddenSpotlight.status).toBe(403);

    // ADMIN auto-imports all eligible jerseys -> 2 added
    const importRes = await app.request(
      `/api/v1/contests/${contest.id}/auto-import`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ scope: 'all' }),
      },
      env
    );
    expect(importRes.status).toBe(200);
    const importJson = (await importRes.json()) as {
      addedCount: number;
      skippedCount: number;
      totalSubmissions: number;
    };
    expect(importJson.addedCount).toBe(2);
    expect(importJson.totalSubmissions).toBe(2);

    // Idempotent second run: skips existing users without leaking R2 objects
    const r2Before = r2Store.size;
    const importAgain = await app.request(
      `/api/v1/contests/${contest.id}/auto-import`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(importAgain.status).toBe(200);
    expect(((await importAgain.json()) as { addedCount: number }).addedCount).toBe(0);
    expect(r2Store.size).toBe(r2Before);

    // Public detail returns submissions and allows admin to start shared 30s countdown spotlight
    const detailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const detailJson = (await detailRes.json()) as {
      submissions: Array<{ id: string }>;
      contest: { spotlight: unknown };
    };
    expect(detailJson.submissions).toHaveLength(2);
    expect(detailJson.contest.spotlight).toBeNull();

    const firstSubId = detailJson.submissions[0]!.id;
    const spotlightRes = await app.request(
      `/api/v1/contests/${contest.id}/spotlight`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ submissionId: firstSubId, durationSec: 30 }),
      },
      env
    );
    expect(spotlightRes.status).toBe(200);

    // Every anonymous / logged-in viewer sees the active countdown spotlight & serverNow
    const publicDetailAfter = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const publicJson = (await publicDetailAfter.json()) as {
      serverNow: string;
      contest: { spotlight: { submissionId: string; durationSec: number; endsAt: string } | null };
    };
    expect(publicJson.contest.spotlight).not.toBeNull();
    expect(publicJson.contest.spotlight?.submissionId).toBe(firstSubId);
    expect(publicJson.contest.spotlight?.durationSec).toBe(30);
    expect(Date.parse(publicJson.contest.spotlight!.endsAt)).toBeGreaterThan(
      Date.parse(publicJson.serverNow)
    );

    // Clear spotlight -> null
    const clearRes = await app.request(
      `/api/v1/contests/${contest.id}/spotlight`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ submissionId: null, durationSec: 30 }),
      },
      env
    );
    expect(clearRes.status).toBe(200);
    const clearedDetail = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    expect(
      ((await clearedDetail.json()) as { contest: { spotlight: unknown } }).contest.spotlight
    ).toBeNull();
  });

  it('starts (default 15m = 900s), broadcasts via contests list/detail, updates, and clears creation design timer', async () => {
    const { env } = createTestEnv({ seed: true });
    const app = createApp();

    const adminLogin = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@trikot-bee.local',
          password: 'Admin1234!',
        }),
      },
      env
    );
    const adminCookies = extractCookies(adminLogin);

    const userReg = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'designer1',
          email: 'designer1@example.com',
          password: 'Password123!',
        }),
      },
      env
    );
    const userCookies = extractCookies(userReg);

    const now = Date.now();
    const day = 86_400_000;
    const contestRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: '15 Min Live Design Sprint',
          description: 'Design your jersey in 15 minutes!',
          submissionStart: new Date(now - 60_000).toISOString(),
          votingStart: new Date(now + day).toISOString(),
          votingEnd: new Date(now + 2 * day).toISOString(),
          maxVotesPerUser: 3,
          allowSelfVote: false,
        }),
      },
      env
    );
    expect(contestRes.status).toBe(201);
    const { contest } = (await contestRes.json()) as { contest: { id: string } };

    // Normal USER forbidden -> 403
    const forbidden = await app.request(
      `/api/v1/contests/${contest.id}/design-timer`,
      { method: 'POST', headers: { Cookie: cookieHeader(userCookies) } },
      env
    );
    expect(forbidden.status).toBe(403);

    // ADMIN starts creation countdown with empty body -> defaults to 900s (15 min)
    const startDefault = await app.request(
      `/api/v1/contests/${contest.id}/design-timer`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(startDefault.status).toBe(200);
    const startedJson = (await startDefault.json()) as {
      serverNow: string;
      contest: { designTimer: { endsAt: string; durationSec: number } | null };
    };
    expect(startedJson.contest.designTimer).not.toBeNull();
    expect(startedJson.contest.designTimer?.durationSec).toBe(900);
    const deltaMs =
      Date.parse(startedJson.contest.designTimer!.endsAt) - Date.parse(startedJson.serverNow);
    expect(deltaMs).toBe(900_000);

    // Public list returns serverNow + active designTimer
    const listRes = await app.request('/api/v1/contests', {}, env);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      serverNow: string;
      contests: Array<{ id: string; designTimer: { endsAt: string; durationSec: number } | null }>;
    };
    expect(typeof listJson.serverNow).toBe('string');
    const found = listJson.contests.find((c) => c.id === contest.id);
    expect(found?.designTimer?.durationSec).toBe(900);

    // Public detail also returns designTimer
    const detailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const detailJson = (await detailRes.json()) as {
      contest: { designTimer: { endsAt: string; durationSec: number } | null };
    };
    expect(detailJson.contest.designTimer?.durationSec).toBe(900);

    // ADMIN updates to 10 minutes (600s)
    const updateRes = await app.request(
      `/api/v1/contests/${contest.id}/design-timer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ durationSec: 600 }),
      },
      env
    );
    expect(updateRes.status).toBe(200);
    const updatedJson = (await updateRes.json()) as {
      contest: { designTimer: { durationSec: number } | null };
    };
    expect(updatedJson.contest.designTimer?.durationSec).toBe(600);

    // ADMIN clears designTimer -> null
    const stopRes = await app.request(
      `/api/v1/contests/${contest.id}/design-timer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ durationSec: null }),
      },
      env
    );
    expect(stopRes.status).toBe(200);
    const stoppedJson = (await stopRes.json()) as {
      contest: { designTimer: unknown };
    };
    expect(stoppedJson.contest.designTimer).toBeNull();
  });

  it('supports 3-tier Christmas rating votes (bad/good/super) and 1-pass Showcase -> Winners & Losers Bracket 1v1 duels', async () => {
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

    const regAndDesign = async (username: string, color: string) => {
      const reg = await app.request(
        '/api/v1/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            email: `${username}@example.com`,
            password: 'Password123!',
          }),
        },
        env
      );
      const cookies = extractCookies(reg);
      const designRes = await app.request(
        '/api/v1/designs',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(cookies) },
          body: JSON.stringify({
            templateId,
            title: `Trikot ${username}`,
            configJson: { ...DEFAULT_DESIGN_CONFIG, baseColor: color },
            previewFrontDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
            previewBackDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
            isPublic: true,
          }),
        },
        env
      );
      const designId = ((await designRes.json()) as { design: { id: string } }).design.id;
      return { cookies, designId };
    };

    const p1 = await regAndDesign('xmas1', '#B91C1C');
    const p2 = await regAndDesign('xmas2', '#065F46');
    const p3 = await regAndDesign('xmas3', '#1E3A8A');
    const p4 = await regAndDesign('xmas4', '#EAB308');

    const now = Date.now();
    const day = 86_400_000;
    const cRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Weihnachts Bracket Cup',
          description: '1 Durchlauf + Gewinner & Verlierer Bracket',
          submissionStart: new Date(now - day).toISOString(),
          votingStart: new Date(now + day).toISOString(),
          votingEnd: new Date(now + 2 * day).toISOString(),
          maxVotesPerUser: 1,
          allowSelfVote: false,
        }),
      },
      env
    );
    const { contest } = (await cRes.json()) as { contest: { id: string } };

    const submitFor = async (player: { cookies: Record<string, string>; designId: string }) => {
      const r = await app.request(
        `/api/v1/contests/${contest.id}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(player.cookies) },
          body: JSON.stringify({ designId: player.designId }),
        },
        env
      );
      expect(r.status).toBe(201);
      return ((await r.json()) as { submission: { id: string } }).submission.id;
    };

    const s1 = await submitFor(p1);
    const s2 = await submitFor(p2);
    const s3 = await submitFor(p3);
    const s4 = await submitFor(p4);

    // Start 1-pass Tournament Showcase (auto-transitions into VOTING phase)
    const startRes = await app.request(
      `/api/v1/contests/${contest.id}/tournament/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ durationSec: 25 }),
      },
      env
    );
    expect(startRes.status).toBe(200);
    const startBody = (await startRes.json()) as {
      contest: {
        phase: string;
        spotlight: { submissionId: string } | null;
        tournament: { stage: string; showcaseQueue: string[]; showcaseIndex: number } | null;
      };
    };
    expect(startBody.contest.phase).toBe('VOTING');
    expect(startBody.contest.tournament?.stage).toBe('SHOWCASE');
    expect(startBody.contest.tournament?.showcaseQueue).toHaveLength(4);
    expect(startBody.contest.tournament?.showcaseIndex).toBe(0);

    // Admin rates all 4 jerseys using bad (1), good (2), super (3) — exceeds maxVotesPerUser=1 cleanly
    const rate = async (submissionId: string, rating: 'bad' | 'good' | 'super') => {
      const res = await app.request(
        `/api/v1/contests/${contest.id}/vote`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
          body: JSON.stringify({ submissionId, rating }),
        },
        env
      );
      expect(res.status).toBe(201);
    };
    await rate(s1, 'super'); // 3 pts
    await rate(s2, 'good'); // 2 pts
    await rate(s3, 'bad'); // 1 pt
    await rate(s4, 'super'); // 3 pts (plus extra super from p1/p2/p3 so clear ranking)

    const p1RateS4 = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(p1.cookies) },
        body: JSON.stringify({ submissionId: s4, rating: 'super' }),
      },
      env
    );
    expect(p1RateS4.status).toBe(201);

    // Tampered weight without rating still rejected
    const badWeight = await app.request(
      `/api/v1/contests/${contest.id}/vote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(p2.cookies) },
        body: JSON.stringify({ submissionId: s2, weight: 3 }),
      },
      env
    );
    expect(badWeight.status).toBe(400);

    // Leaderboard reflects rating points and breakdown (s4: 6, s1: 3, s2: 2, s3: 1)
    const lbRes = await app.request(`/api/v1/contests/${contest.id}/leaderboard`, {}, env);
    const lbBody = (await lbRes.json()) as {
      entries: Array<{
        submissionId: string;
        totalPoints: number;
        ratingBreakdown?: { bad: number; good: number; super: number };
      }>;
    };
    expect(lbBody.entries.map((e) => e.submissionId)).toEqual([s4, s1, s2, s3]);
    expect(lbBody.entries[0]?.totalPoints).toBe(6);
    expect(lbBody.entries[0]?.ratingBreakdown).toEqual({ bad: 0, good: 0, super: 2 });

    // Advance showcase 3 times (indices 1, 2, 3), then 4th advance splits into Winners & Losers Brackets
    for (let idx = 1; idx <= 3; idx++) {
      const adv = await app.request(
        `/api/v1/contests/${contest.id}/tournament/advance`,
        { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
        env
      );
      expect(adv.status).toBe(200);
      const b = (await adv.json()) as { contest: { tournament: { stage: string; showcaseIndex: number } } };
      expect(b.contest.tournament.stage).toBe('SHOWCASE');
      expect(b.contest.tournament.showcaseIndex).toBe(idx);
    }

    const toBracket = await app.request(
      `/api/v1/contests/${contest.id}/tournament/advance`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(toBracket.status).toBe(200);
    const bracketBody = (await toBracket.json()) as {
      contest: {
        spotlight: unknown;
        tournament: {
          stage: string;
          activeMatchId: string;
          matches: Array<{ id: string; side: string; submissionAId: string; submissionBId: string }>;
        };
      };
    };
    expect(bracketBody.contest.spotlight).toBeNull();
    expect(bracketBody.contest.tournament.stage).toBe('BRACKET');
    // First match is Losers Bracket (s2 vs s3)
    expect(bracketBody.contest.tournament.activeMatchId).toBe('losers-r1-m0');

    // Players vote in Losers duel (s3 beats s2 2-1 -> upsert overwrite tested too)
    await app.request(
      `/api/v1/contests/${contest.id}/bracket-vote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(p1.cookies) },
        body: JSON.stringify({ matchId: 'losers-r1-m0', submissionId: s2 }),
      },
      env
    );
    // p1 switches mind -> updates vote cleanly via UPSERT
    await app.request(
      `/api/v1/contests/${contest.id}/bracket-vote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(p1.cookies) },
        body: JSON.stringify({ matchId: 'losers-r1-m0', submissionId: s3 }),
      },
      env
    );
    await app.request(
      `/api/v1/contests/${contest.id}/bracket-vote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(p4.cookies) },
        body: JSON.stringify({ matchId: 'losers-r1-m0', submissionId: s3 }),
      },
      env
    );

    // Advance Losers duel -> opens Winners Final (s4 vs s1)
    const afterLosers = await app.request(
      `/api/v1/contests/${contest.id}/tournament/advance`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    const afterLosersJson = (await afterLosers.json()) as {
      contest: {
        tournament: { stage: string; activeMatchId: string; losersChampionId: string };
      };
    };
    expect(afterLosersJson.contest.tournament.stage).toBe('BRACKET');
    expect(afterLosersJson.contest.tournament.losersChampionId).toBe(s3);
    expect(afterLosersJson.contest.tournament.activeMatchId).toBe('winners-r1-m0');

    // Vote in Winners Final (s1 wins over s4 2-0)
    for (const voter of [p2.cookies, p3.cookies]) {
      await app.request(
        `/api/v1/contests/${contest.id}/bracket-vote`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(voter) },
          body: JSON.stringify({ matchId: 'winners-r1-m0', submissionId: s1 }),
        },
        env
      );
    }

    // Advance final -> FINISHED with both winnersChampionId & losersChampionId
    const finishedRes = await app.request(
      `/api/v1/contests/${contest.id}/tournament/advance`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    const finishedJson = (await finishedRes.json()) as {
      contest: {
        tournament: {
          stage: string;
          winnersChampionId: string;
          losersChampionId: string;
        };
      };
    };
    expect(finishedJson.contest.tournament.stage).toBe('FINISHED');
    expect(finishedJson.contest.tournament.losersChampionId).toBe(s3);
    expect(finishedJson.contest.tournament.winnersChampionId).toBe(s1);
  });

  it('syncs designTimer to votingStart and auto-transitions SUBMISSION into VOTING + 1-pass SHOWCASE on submission end without re-triggering after reset', async () => {
    const { env, sqlite } = createTestEnv({ seed: true });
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

    const now = Date.now();
    const contestRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Auto Transition Cup',
          description: 'Auto submission-end -> voting showcase verification.',
          requiredTemplateId: null,
          submissionStart: new Date(now - 60_000).toISOString(),
          votingStart: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
          votingEnd: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
          maxVotesPerUser: 3,
          allowSelfVote: true,
        }),
      },
      env
    );
    expect(contestRes.status).toBe(201);
    const { contest } = (await contestRes.json()) as { contest: { id: string } };

    // 1. Admin starts creation countdown (300s) -> votingStart syncs to designTimer.endsAt
    const timerRes = await app.request(
      `/api/v1/contests/${contest.id}/design-timer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ durationSec: 300 }),
      },
      env
    );
    expect(timerRes.status).toBe(200);
    const timerJson = (await timerRes.json()) as {
      contest: {
        phase: string;
        votingStart: string;
        votingEnd: string;
        designTimer: { endsAt: string; durationSec: number } | null;
      };
    };
    expect(timerJson.contest.phase).toBe('SUBMISSION');
    expect(timerJson.contest.designTimer).not.toBeNull();
    expect(timerJson.contest.votingStart).toBe(timerJson.contest.designTimer!.endsAt);
    expect(Date.parse(timerJson.contest.votingEnd)).toBeGreaterThan(
      Date.parse(timerJson.contest.votingStart)
    );

    // 2. Two players create & submit jerseys while in SUBMISSION
    const makeAndSubmit = async (email: string, username: string, title: string) => {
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
            title,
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
      expect(sRes.status).toBe(201);
      return ((await sRes.json()) as { submission: { id: string } }).submission.id;
    };

    const subA = await makeAndSubmit('auto_a@example.com', 'auto_a', 'Jersey A');
    const subB = await makeAndSubmit('auto_b@example.com', 'auto_b', 'Jersey B');

    // 3. Simulate timer expiration -> voting_start 2 seconds in the past
    const expiredIso = new Date(Date.now() - 2000).toISOString();
    sqlite
      .prepare(`UPDATE contests SET voting_start = ?, design_ends_at = ? WHERE id = ?`)
      .run(expiredIso, expiredIso, contest.id);

    // Next GET /contests/:id automatically transitions into VOTING + 1-pass SHOWCASE
    const autoDetailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    expect(autoDetailRes.status).toBe(200);
    const autoDetail = (await autoDetailRes.json()) as {
      contest: {
        phase: string;
        spotlight: { submissionId: string } | null;
        tournament: { stage: string; showcaseIndex: number; showcaseQueue: string[] } | null;
      };
    };
    expect(autoDetail.contest.phase).toBe('VOTING');
    expect(autoDetail.contest.tournament?.stage).toBe('SHOWCASE');
    expect(autoDetail.contest.tournament?.showcaseIndex).toBe(0);
    expect(autoDetail.contest.tournament?.showcaseQueue).toEqual([subA, subB]);
    expect(autoDetail.contest.spotlight?.submissionId).toBe(subA);

    // 4. Explicit admin tournament/reset stays null and does NOT immediately re-auto-start
    const resetRes = await app.request(
      `/api/v1/contests/${contest.id}/tournament/reset`,
      { method: 'POST', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as {
      contest: { tournament: unknown; spotlight: unknown };
    };
    expect(resetBody.contest.tournament).toBeNull();
    expect(resetBody.contest.spotlight).toBeNull();

    const afterResetRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const afterResetBody = (await afterResetRes.json()) as {
      contest: { phase: string; tournament: unknown; spotlight: unknown };
    };
    expect(afterResetBody.contest.phase).toBe('VOTING');
    expect(afterResetBody.contest.tournament).toBeNull();
    expect(afterResetBody.contest.spotlight).toBeNull();

    // 5. Starting a new designTimer and manually jumping to VOTING clamps designTimer.endsAt <= serverNow
    await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ targetPhase: 'SUBMISSION' }),
      },
      env
    );
    await app.request(
      `/api/v1/contests/${contest.id}/design-timer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ durationSec: 600 }),
      },
      env
    );
    const earlyVoteRes = await app.request(
      `/api/v1/contests/${contest.id}/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ targetPhase: 'VOTING' }),
      },
      env
    );
    expect(earlyVoteRes.status).toBe(200);
    const earlyVoteJson = (await earlyVoteRes.json()) as {
      contest: { phase: string; designTimer: { endsAt: string } | null; votingStart: string };
    };
    expect(earlyVoteJson.contest.phase).toBe('VOTING');
    expect(earlyVoteJson.contest.designTimer).not.toBeNull();
    expect(Date.parse(earlyVoteJson.contest.designTimer!.endsAt)).toBeLessThanOrEqual(
      Date.parse(earlyVoteJson.contest.votingStart) + 2000
    );
  });

  it('allows ADMIN (and forbids USER) to delete individual contest submissions and cleans R2 + spotlight', async () => {
    const { env, r2Store } = createTestEnv({ seed: true });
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

    const regRes = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'del_player@example.com',
          username: 'del_player',
          password: 'Password123!',
        }),
      },
      env
    );
    const playerCookies = extractCookies(regRes);

    const now = Date.now();
    const contestRes = await app.request(
      '/api/v1/contests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({
          title: 'Delete Submission Cup',
          description: 'Admin submission removal verification.',
          requiredTemplateId: null,
          submissionStart: new Date(now - 60_000).toISOString(),
          votingStart: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
          votingEnd: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
          maxVotesPerUser: 3,
          allowSelfVote: false,
        }),
      },
      env
    );
    const { contest } = (await contestRes.json()) as { contest: { id: string } };

    const dRes = await app.request(
      '/api/v1/designs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(playerCookies) },
        body: JSON.stringify({
          templateId,
          title: 'Entfernen Test',
          configJson: DEFAULT_DESIGN_CONFIG,
          previewFrontDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
          previewBackDataUrl: toDataUrl('image/webp', makeWebpVp8lBytes(160, 160)),
        }),
      },
      env
    );
    const { design } = (await dRes.json()) as { design: { id: string } };

    const subRes = await app.request(
      `/api/v1/contests/${contest.id}/submit`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(playerCookies) },
        body: JSON.stringify({ designId: design.id }),
      },
      env
    );
    expect(subRes.status).toBe(201);
    const { submission } = (await subRes.json()) as {
      submission: { id: string; frozenPreviewFrontUrl: string; frozenPreviewBackUrl: string };
    };
    const r2KeyFront = submission.frozenPreviewFrontUrl.replace('/api/v1/media/', '');
    const r2KeyBack = submission.frozenPreviewBackUrl.replace('/api/v1/media/', '');
    expect(r2Store.has(r2KeyFront)).toBe(true);
    expect(r2Store.has(r2KeyBack)).toBe(true);

    // Put this submission into spotlight
    await app.request(
      `/api/v1/contests/${contest.id}/spotlight`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminCookies) },
        body: JSON.stringify({ submissionId: submission.id, durationSec: 30 }),
      },
      env
    );

    // Normal USER forbidden -> 403
    const userDelRes = await app.request(
      `/api/v1/contests/${contest.id}/submissions/${submission.id}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(playerCookies) } },
      env
    );
    expect(userDelRes.status).toBe(403);

    // ADMIN deletes submission -> 204
    const adminDelRes = await app.request(
      `/api/v1/contests/${contest.id}/submissions/${submission.id}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader(adminCookies) } },
      env
    );
    expect(adminDelRes.status).toBe(204);

    // Submission gone, spotlight cleared, R2 keys cleaned up
    const detailRes = await app.request(`/api/v1/contests/${contest.id}`, {}, env);
    const detailJson = (await detailRes.json()) as {
      contest: { spotlight: unknown };
      submissions: unknown[];
    };
    expect(detailJson.submissions).toHaveLength(0);
    expect(detailJson.contest.spotlight).toBeNull();
    expect(r2Store.has(r2KeyFront)).toBe(false);
    expect(r2Store.has(r2KeyBack)).toBe(false);
  });
});
