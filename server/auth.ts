// Owner-key access (tech-design §8): no sign-in flow. /api/unlock?key=<OWNER_KEY> sets the
// pmds_owner cookie to hex HMAC-SHA256(OWNER_KEY, 'pmds-owner-v1'); every other /api route
// checks it here. Cron and audit callers use Bearer secrets instead.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { testers } from './db/schema.js';
import { error } from './http.js';

export const OWNER_COOKIE = 'pmds_owner';
/** Non-httpOnly marker set alongside the owner cookie; never trusted by the server. */
export const UNLOCKED_COOKIE = 'pmds_unlocked';
const OWNER_MESSAGE = 'pmds-owner-v1';

export function ownerCookieValue(ownerKey: string): string {
  return createHmac('sha256', ownerKey).update(OWNER_MESSAGE).digest('hex');
}

/** Constant-time string compare; a length mismatch returns false without comparing. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export async function requireOwner(req: Request): Promise<{ userId: 'owner' } | Response> {
  const key = process.env.OWNER_KEY;
  if (!key) return error(500, 'OWNER_KEY is not set');
  const got = readCookie(req, OWNER_COOKIE);
  if (!got || !safeEqual(got, ownerCookieValue(key))) return error(401, 'This is a private app');
  return { userId: 'owner' };
}

// Beta testers (docs/superpowers/specs/2026-12-10-beta-invites-design.md): /api/join?t=<token> sets
// pmds_tester to the token; the testers table holds only sha256(token).
export const TESTER_COOKIE = 'pmds_tester';
export const REVOKED_MESSAGE = 'This invite was turned off';
const LAST_SEEN_EVERY_MS = 5 * 60_000;

export type Viewer = { userId: string; role: 'owner' | 'tester'; name?: string; testerId?: string };

export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');
export const newInviteToken = (): string => randomBytes(32).toString('base64url');
export const testerUserId = (testerId: string): string => `tester:${testerId}`;

/** The tester row for an invite token, revoked or not; undefined when the token is unknown. */
export async function testerByToken(db: Db, token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return undefined;
  const [row] = await db.select().from(testers).where(eq(testers.tokenHash, hashToken(token))).limit(1);
  return row;
}

/**
 * The owner (owner cookie, checked first) or an active beta tester (tester cookie). Used only by the
 * read-and-play routes; everything else stays requireOwner. Refreshes the tester's last_seen_at at
 * most every 5 minutes.
 */
export async function requireUser(req: Request, getDb: () => Db, now: Date = new Date()): Promise<Viewer | Response> {
  const key = process.env.OWNER_KEY;
  if (!key) return error(500, 'OWNER_KEY is not set');
  const owner = readCookie(req, OWNER_COOKIE);
  if (owner && safeEqual(owner, ownerCookieValue(key))) return { userId: 'owner', role: 'owner' };
  const token = readCookie(req, TESTER_COOKIE);
  if (!token) return error(401, 'This is a private app');
  const db = getDb(); // only once a tester cookie is present: no database for anonymous requests
  const row = await testerByToken(db, token);
  if (!row) return error(401, 'This is a private app');
  if (row.revokedAt) return error(401, REVOKED_MESSAGE);
  if (!row.lastSeenAt || now.getTime() - row.lastSeenAt.getTime() > LAST_SEEN_EVERY_MS) {
    await db
      .update(testers)
      .set({ lastSeenAt: now })
      .where(and(eq(testers.id, row.id), or(isNull(testers.lastSeenAt), lt(testers.lastSeenAt, new Date(now.getTime() - LAST_SEEN_EVERY_MS)))));
  }
  return { userId: testerUserId(row.id), role: 'tester', name: row.name, testerId: row.id };
}

function requireBearer(req: Request, secret: string | undefined, name: string): true | Response {
  if (!secret) return error(500, `${name} is not set`);
  const got = req.headers.get('authorization') ?? '';
  return safeEqual(got, `Bearer ${secret}`) ? true : error(401, 'unauthorized');
}

export const requireCron = (req: Request): true | Response => requireBearer(req, process.env.CRON_SECRET, 'CRON_SECRET');
export const requireAudit = (req: Request): true | Response => requireBearer(req, process.env.AUDIT_SECRET, 'AUDIT_SECRET');
