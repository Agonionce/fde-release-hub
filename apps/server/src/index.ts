import { buildApp } from './app';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

async function main() {
  const app = await buildApp({
    databaseUrl: process.env.DATABASE_URL,
    logger: true,
  });

  await app.listen({ port, host });
  console.log(`[fde-server] listening on http://${host}:${port}`);
}

main().catch((err) => {
  console.error('[fde-server] fatal startup error:', err);
  process.exit(1);
});
