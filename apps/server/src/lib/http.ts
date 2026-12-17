import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { ApiErrorCode, ApiErrorEnvelope, ApiSuccessEnvelope } from '@fde/shared';

export class AppError extends Error {
  public readonly code: ApiErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: ApiErrorCode,
    message: string,
    statusCode = 400,
    details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function ok<T>(data: T): ApiSuccessEnvelope<T> {
  return {
    success: true,
    data,
  };
}

export function createId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      const payload: ApiErrorEnvelope = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
          details: error.issues,
        },
      };
      return reply.status(400).send(payload);
    }

    if (error instanceof AppError) {
      const payload: ApiErrorEnvelope = {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      };
      return reply.status(error.statusCode).send(payload);
    }

    app.log.error(error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    const payload: ApiErrorEnvelope = {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message,
      },
    };
    return reply.status(500).send(payload);
  });
}
