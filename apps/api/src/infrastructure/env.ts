import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://kituser:change_me_strong_db_password@localhost:5432/kitstudio'),
  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_BUCKET: z.string().min(1).default('trikot-bee'),
  S3_ACCESS_KEY: z.string().min(1).default('minioadmin'),
  S3_SECRET_KEY: z.string().min(1).default('minioadmin'),
  S3_REGION: z.string().default('us-east-1'),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('dev-jwt-access-secret-replace-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .optional(),
  COOKIE_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_API_URL: z.string().default(''),
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  JWT_REFRESH_SECRET: parsed.JWT_REFRESH_SECRET ?? `${parsed.JWT_SECRET}:refresh`,
};
