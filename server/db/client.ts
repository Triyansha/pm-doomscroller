import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import ws from 'ws';
import * as schema from './schema';

/**
 * Driver-agnostic database handle (neon-serverless in production, pglite in tests).
 * Supports `db.transaction()`. Advisory locks must be `pg_advisory_xact_lock` inside
 * `db.transaction()`, never session-level `pg_advisory_lock` (pooled connections).
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Drizzle over Neon's WebSocket pool. Throws when DATABASE_URL is missing, at call time not import time. */
export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Add the Neon connection string to the environment.');
  if (typeof WebSocket === 'undefined') neonConfig.webSocketConstructor = ws;
  return drizzle(new Pool({ connectionString: url }), { schema });
}
