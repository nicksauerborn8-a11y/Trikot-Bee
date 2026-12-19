import { DomainError } from '../domain/errors.js';
import { logSecurityEvent } from './logging/securityLogger.js';

export interface WorkerEnv {
  trikot_bee_db: D1Database;
  MEDIA_BUCKET: R2Bucket;
  ASSETS?: Fetcher;
  JWT_SECRET: string;
  JWT_REFRESH_SECRET?: string;
  SITE_ACCESS_PASSWORD?: string;
  COOKIE_SECURE?: string;
  PUBLIC_API_URL?: string;
}

export interface EnvConfig {
  jwtSecret: string;
  jwtRefreshSecret: string;
  siteAccessPassword: string | null;
  cookieSecure: boolean;
  publicApiUrl: string;
}

export function getEnvConfig(env: WorkerEnv): EnvConfig {
  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret || jwtSecret.length < 16) {
    logSecurityEvent('ENV_MISCONFIGURED', { detail: 'jwt_secret_missing_or_short' });
    throw new DomainError(
      'MISCONFIGURED_ENV',
      500,
      'Serverkonfiguration unvollständig.'
    );
  }

  const refreshSecret = env.JWT_REFRESH_SECRET?.trim();
  const cookieSecure = env.COOKIE_SECURE !== 'false';
  const hasSeparateRefresh = Boolean(refreshSecret && refreshSecret.length >= 16);
  if (cookieSecure && !hasSeparateRefresh) {
    logSecurityEvent('ENV_MISCONFIGURED', { detail: 'jwt_refresh_secret_fallback_in_prod' });
  }

  const siteAccessPassword = env.SITE_ACCESS_PASSWORD?.trim() || null;

  return {
    jwtSecret,
    jwtRefreshSecret: hasSeparateRefresh ? refreshSecret! : `${jwtSecret}:refresh`,
    siteAccessPassword,
    cookieSecure,
    publicApiUrl: (env.PUBLIC_API_URL ?? '').trim().replace(/\/$/, ''),
  };
}
