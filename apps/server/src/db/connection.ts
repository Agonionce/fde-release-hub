import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client/sqlite3';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from './schema';

export type DB = LibSQLDatabase<typeof schema>;

// libSQL's interactive transaction swaps the underlying SQLite connection. Keep the same
// handle for :memory: and serialize reads too, so no handler observes a partial webhook.
export async function connect(
  url = process.env.DATABASE_URL ?? 'file:./data/fde.sqlite' // defensive-ok: optional deployment configuration
) {
  // defensive-ok: only local SQLite URLs have a filesystem parent to create
  if (!url.startsWith('file:') || url === 'file:') throw new Error('DATABASE_URL must be a SQLite file URL');
  if (url !== 'file::memory:') {
    // defensive-ok: create the parent of a configured local SQLite file on first boot
    const path = url.startsWith('file:/') ? fileURLToPath(url) : decodeURIComponent(url.slice(5));
    await mkdir(dirname(path), { recursive: true });
  }
  const client = createClient({ url });
  const db = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations/', import.meta.url)) });

  let queue = Promise.resolve();
  async function run<T>(action: (db: DB) => Promise<T>, write: boolean): Promise<T> {
    const previous = queue;
    let release!: () => void;
    queue = new Promise<void>(resolve => { release = resolve; });
    await previous;
    // defensive-ok: release the connection and roll back any incomplete request
    try {
      await client.execute(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
      let committed = false;
      // defensive-ok: SQLite transaction cleanup on failed actions
      try {
        const result = await action(db);
        await client.execute('COMMIT');
        committed = true;
        return result;
      } finally {
        if (!committed) await client.execute('ROLLBACK');
      }
    } finally {
      release();
    }
  }

  return {
    read: <T>(action: (db: DB) => Promise<T>) => run(action, false),
    write: <T>(action: (db: DB) => Promise<T>) => run(action, true),
    close: () => client.close(),
  };
}

export type Connection = Awaited<ReturnType<typeof connect>>;
