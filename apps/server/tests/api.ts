import { API_CONTRACT, ApiErrorEnvelopeSchema, createSuccessSchema, type ApiErrorCode } from '@fde/shared';
import type { FastifyInstance } from 'fastify';
import { expect, onTestFinished } from 'vitest';
import type { z } from 'zod';
import { buildApp } from '../src/app';

export async function testApp() {
  const app = await buildApp({ databaseUrl: 'file::memory:' });
  onTestFinished(() => app.close());
  return app;
}

type Contract = typeof API_CONTRACT;
const creations = new Set<keyof Contract>(['createBusiness', 'addRepository', 'createRequirement']);

export async function request<K extends keyof Contract>(
  app: FastifyInstance,
  endpoint: K,
  url: string,
  payload?: Record<string, unknown>
): Promise<z.output<Contract[K]['response']>> {
  const { method, response } = API_CONTRACT[endpoint];
  const result = await app.inject({ method, url, payload });
  expect(result.statusCode, result.body).toBe(creations.has(endpoint) ? 201 : 200);
  const body = result.json();
  expect(body).toStrictEqual(createSuccessSchema(response).parse(body));
  return body.data;
}

export async function expectError(
  app: FastifyInstance, method: 'POST' | 'GET' | 'PATCH', url: string,
  status: number, code: ApiErrorCode, payload?: Record<string, unknown>
) {
  const response = await app.inject({ method, url, payload });
  expect(response.statusCode, response.body).toBe(status);
  const { error } = ApiErrorEnvelopeSchema.parse(response.json());
  expect(error.code).toBe(code);
  expect(error.message).not.toBe('');
}

export async function webhook(
  app: FastifyInstance,
  event: z.input<typeof API_CONTRACT.ingestNormalizedWebhook.body>
) {
  const result = await request(app, 'ingestNormalizedWebhook', '/api/webhooks/git', event);
  expect(result.processedCount).toBe(1);
  expect(result.eventIds).toHaveLength(1);
  return result;
}
