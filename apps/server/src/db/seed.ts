import { DEMO_BUSINESSES } from '@fde/shared';

/**
 * Baseline seed entrypoint (`pnpm db:seed`).
 * Codex (`fde-be`) will expand this to idempotently populate Drizzle/LibSQL tables from `@fde/shared` DEMO_* fixtures.
 */
async function main() {
  console.log(
    `[db:seed] Baseline contract ready with ${DEMO_BUSINESSES.length} demo businesses.`
  );
}

main().catch((err) => {
  console.error('[db:seed] failed:', err);
  process.exit(1);
});
