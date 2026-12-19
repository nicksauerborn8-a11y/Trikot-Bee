export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let refreshPromise: Promise<boolean> | null = null;

const NO_REFRESH_PATHS = new Set([
  '/api/v1/auth/refresh',
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/logout',
]);

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const TRANSIENT_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [400, 900];

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'trikot-bee');
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const canRetryTransient = !NO_REFRESH_PATHS.has(path);
  let response: Response | null = null;
  let lastNetworkError: unknown = null;

  for (let attempt = 0; attempt <= (canRetryTransient ? RETRY_DELAYS_MS.length : 0); attempt++) {
    try {
      response = await fetch(path, {
        ...options,
        headers,
        credentials: 'include',
      });
      if (
        canRetryTransient &&
        TRANSIENT_STATUSES.has(response.status) &&
        attempt < RETRY_DELAYS_MS.length
      ) {
        await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]!));
        continue;
      }
      lastNetworkError = null;
      break;
    } catch (err) {
      lastNetworkError = err;
      if (!canRetryTransient || attempt >= RETRY_DELAYS_MS.length) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]!));
    }
  }

  if (!response) {
    throw lastNetworkError instanceof Error ? lastNetworkError : new Error('Netzwerkfehler');
  }

  if (
    response.status === 401 &&
    retryOnUnauthorized &&
    !NO_REFRESH_PATHS.has(path)
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errObj = (body as { error?: { code?: string; message?: string } }).error;
    if (response.status === 401 && errObj?.code === 'SITE_LOCKED' && typeof window !== 'undefined') {
      window.location.reload();
    }
    throw new ApiError(
      response.status,
      errObj?.code ?? 'HTTP_ERROR',
      errObj?.message ?? `Anfrage fehlgeschlagen (${response.status})`
    );
  }

  return body as T;
}
