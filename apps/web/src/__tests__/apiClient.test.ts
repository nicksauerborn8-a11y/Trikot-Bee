import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '../api/client';

describe('apiFetch session refresh', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refreshes and retries GET /api/v1/auth/me when access token expired (401)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'TOKEN_EXPIRED' } }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'u1' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'u1', username: 'ana' } }), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    const res = await apiFetch<{ user: { username: string } }>('/api/v1/auth/me');
    expect(res.user.username).toBe('ana');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/v1/auth/refresh');
  });

  it('does not attempt token refresh on failed /api/v1/auth/login', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'Ungültige Zugangsdaten.' } }), {
        status: 401,
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiFetch('/api/v1/auth/login', { method: 'POST', body: '{}' })
    ).rejects.toThrow('Ungültige Zugangsdaten.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
