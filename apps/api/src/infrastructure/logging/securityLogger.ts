export type SecurityEventType =
  | 'AUTH_LOGIN_FAILED'
  | 'AUTH_ROLE_DENIED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'CSRF_FORBIDDEN'
  | 'SITE_GATE_FAILED'
  | 'SITE_GATE_UNLOCKED'
  | 'ADMIN_ACTION'
  | 'ENV_MISCONFIGURED';

export function getClientIp(headers: Headers): string {
  const cfIp = headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown';
}

export function logSecurityEvent(
  event: SecurityEventType,
  meta: Record<string, string | number | boolean | null | undefined> = {}
): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    type: 'security',
    event,
    ...meta,
  });
  if (event === 'SITE_GATE_UNLOCKED' || event === 'ADMIN_ACTION') {
    console.info(payload);
  } else {
    console.warn(payload);
  }
}
