import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { connect } from './db/connection';
import { seedDemo } from './db/demo';
import { registerErrorHandler } from './lib/http';
import { registerRoutes } from './routes';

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

  const connection = await connect(options.databaseUrl);
  app.addHook('onClose', async () => connection.close());
  await connection.write(seedDemo);
  registerRoutes(app, connection);
  return app;
}
