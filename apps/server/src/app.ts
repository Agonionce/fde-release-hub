import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { HealthResponseDataSchema } from '@fde/shared';
import { nowIso, ok, registerErrorHandler } from './lib/http';

export interface BuildAppOptions {
  databaseUrl?: string;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false,
  });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  registerErrorHandler(app);

  app.get('/api/health', async () => {
    const payload = HealthResponseDataSchema.parse({
      status: 'ok',
      service: '@fde/server',
      timestamp: nowIso(),
    });
    return ok(payload);
  });

  return app;
}
