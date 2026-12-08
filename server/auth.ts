// Owner-key access (tech-design §8): no sign-in flow. /api/unlock?key=<OWNER_KEY> sets the
// pmds_owner cookie to hex HMAC-SHA256(OWNER_KEY, 'pmds-owner-v1'); every other /api route
// checks it here. Cron and audit callers use Bearer secrets instead.
import { createHmac, timingSafeEqual } from 'node:crypto';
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

function requireBearer(req: Request, secret: string | undefined, name: string): true | Response {
  if (!secret) return error(500, `${name} is not set`);
  const got = req.headers.get('authorization') ?? '';
  return safeEqual(got, `Bearer ${secret}`) ? true : error(401, 'unauthorized');
}

export const requireCron = (req: Request): true | Response => requireBearer(req, process.env.CRON_SECRET, 'CRON_SECRET');
export const requireAudit = (req: Request): true | Response => requireBearer(req, process.env.AUDIT_SECRET, 'AUDIT_SECRET');
