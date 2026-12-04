import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';
import { DomainError } from '../../domain/errors.js';
import type { AppEnv } from '../types.js';

export function errorHandler(err: Error, c: Context<AppEnv>): Response {
  if (err instanceof DomainError) {
    return c.json(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      err.statusCode as ContentfulStatusCode
    );
  }

  if (err instanceof ZodError) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Ungültige Eingabedaten.',
          details: err.flatten(),
        },
      },
      400
    );
  }

  if (err instanceof HTTPException) {
    return c.json(
      {
        error: {
          code: 'BAD_REQUEST',
          message: err.message,
        },
      },
      err.status
    );
  }

  console.error('[api] Unhandled error:', err);
  return c.json(
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Ein unerwarteter Serverfehler ist aufgetreten.',
      },
    },
    500
  );
}
