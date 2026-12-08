import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import * as schema from '../../server/db/schema';
import type { Db } from '../../server/db/client';

/** In-memory Postgres (pglite) with every migration in drizzle/ applied. */
export async function makeTestDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
  // pglite and neon-http share the query-builder API the server uses
  return db as unknown as Db;
}
