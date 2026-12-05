import { DomainError } from '../domain/errors.js';

export interface WorkerEnv {
  trikot_bee_db: D1Database;
  MEDIA_BUCKET: R2Bucket;
  ASSETS?: Fetcher;
  JWT_SECRET: string;
  JWT_REFRESH_SECRET?: string;
  COOKIE_SECURE?: string;
  PUBLIC_API_URL?: string;
}

export interface EnvConfig {
  jwtSecret: string;
  jwtRefreshSecret: string;
  cookieSecure: boolean;
  publicApiUrl: string;
}

export function getEnvConfig(env: WorkerEnv): EnvConfig {
  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret || jwtSecret.length < 16) {
    throw new DomainError(
      'MISCONFIGURED_ENV',
      500,
      'JWT_SECRET ist nicht konfiguriert (mind. 16 Zeichen).'
    );
  }

  const refreshSecret = env.JWT_REFRESH_SECRET?.trim();
  return {
    jwtSecret,
    jwtRefreshSecret:
      refreshSecret && refreshSecret.length >= 16 ? refreshSecret : `${jwtSecret}:refresh`,
    cookieSecure: env.COOKIE_SECURE === 'true',
    publicApiUrl: (env.PUBLIC_API_URL ?? '').trim().replace(/\/$/, ''),
  };
}
