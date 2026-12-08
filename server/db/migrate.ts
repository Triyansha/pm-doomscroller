import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import ws from 'ws';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set.');
neonConfig.webSocketConstructor = ws;
const pool = new Pool({ connectionString: url });
await migrate(drizzle(pool), { migrationsFolder: './drizzle' });
await pool.end();
console.log('migrations applied');
