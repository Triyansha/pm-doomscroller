import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export type Db = ReturnType<typeof makeDb>;

function makeDb(url: string) {
  return drizzle(neon(url), { schema });
}

/** Drizzle over Neon HTTP. Throws when DATABASE_URL is missing, at call time not import time. */
export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Add the Neon connection string to the environment.');
  return makeDb(url);
}
