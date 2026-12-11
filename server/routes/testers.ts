// Beta testers, owner only (docs/superpowers/specs/2026-12-10-beta-invites-design.md).
//   GET    /api/testers            -> { testers: TesterRow[] }  (time in app, stories finished, days active)
//   POST   /api/testers {name}     -> 201 { id, link }           (the link is shown once; only its hash is kept)
//   GET    /api/testers/:id        -> { days: TesterDay[] }      (the last 14 LA days)
//   POST   /api/testers/:id {action:'link'} -> { link }          (a fresh link; the old one stops working)
//   DELETE /api/testers/:id        -> { ok: true }               (turns the tester off at once)
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { hashToken, newInviteToken, requireOwner, testerUserId } from '../auth.js';
import type { Db } from '../db/client.js';
import { testers, userEvents, userState } from '../db/schema.js';
import { error, json, withDeps, type Deps } from '../http.js';
import { TZ } from '../state.js';
import { localDay } from '../../shared/events.js';

export interface TesterRow {
  id: string;
  name: string;
  createdAt: string;
  revokedAt: string | null;
  lastSeenAt: string | null;
  weekMs: number;
  totalMs: number;
  finished: number;
  activeDays: number;
}
export interface TesterDay { date: string; ms: number; finished: number }

const WEEK_MS = 7 * 86_400_000;
export const DAYS_SHOWN = 14;
const NameSchema = z.object({ name: z.string().trim().min(1).max(60) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const idOf = (req: Request) => {
  const url = new URL(req.url);
  return url.searchParams.get('id') ?? decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
};
const linkFor = (req: Request, token: string) => `${new URL(req.url).origin}/api/join?t=${token}`;
const dwellMs = (p: unknown) => {
  const ms = (p as { ms?: unknown } | null)?.ms;
  return typeof ms === 'number' && ms > 0 ? ms : 0;
};

/** Per tester: dwell events and the finished map, read in two queries for all testers at once. */
async function activity(db: Db, userIds: string[]) {
  if (userIds.length === 0) return { events: [], states: [] };
  const [events, states] = await Promise.all([
    db.select({ userId: userEvents.userId, type: userEvents.type, ts: userEvents.ts, payload: userEvents.payload }).from(userEvents).where(inArray(userEvents.userId, userIds)),
    db.select({ userId: userState.userId, finished: userState.finished }).from(userState).where(inArray(userState.userId, userIds)),
  ]);
  return { events, states };
}

export function makeTesters(d: Partial<Deps> = {}) {
  const deps = withDeps(d);

  async function list(req: Request): Promise<Response> {
    const db = deps.getDb();
    const rows = await db.select().from(testers).orderBy(asc(testers.createdAt));
    const { events, states } = await activity(db, rows.map((r) => testerUserId(r.id)));
    const now = deps.now().getTime();
    const out: TesterRow[] = rows.map((r) => {
      const uid = testerUserId(r.id);
      const mine = events.filter((e) => e.userId === uid);
      const finished = (states.find((s) => s.userId === uid)?.finished ?? {}) as Record<string, string>;
      return {
        id: r.id,
        name: r.name,
        createdAt: r.createdAt.toISOString(),
        revokedAt: r.revokedAt?.toISOString() ?? null,
        lastSeenAt: r.lastSeenAt?.toISOString() ?? null,
        totalMs: mine.reduce((a, e) => a + (e.type === 'dwell' ? dwellMs(e.payload) : 0), 0),
        weekMs: mine.reduce((a, e) => a + (e.type === 'dwell' && now - e.ts.getTime() < WEEK_MS ? dwellMs(e.payload) : 0), 0),
        finished: Object.keys(finished).length,
        activeDays: new Set(mine.map((e) => localDay(e.ts, TZ))).size,
      };
    });
    return json({ testers: out }, { headers: { 'cache-control': 'private, no-store' } });
  }

  async function days(id: string): Promise<Response> {
    const db = deps.getDb();
    const [row] = await db.select({ id: testers.id }).from(testers).where(eq(testers.id, id)).limit(1);
    if (!row) return error(404, 'tester not found');
    const { events, states } = await activity(db, [testerUserId(id)]);
    const finished = Object.values((states[0]?.finished ?? {}) as Record<string, string>);
    const now = deps.now().getTime();
    const out: TesterDay[] = [];
    for (let i = 0; i < DAYS_SHOWN; i++) {
      const date = localDay(new Date(now - i * 86_400_000), TZ);
      if (out.some((x) => x.date === date)) continue; // DST: two instants on one LA day
      out.push({
        date,
        ms: events.reduce((a, e) => a + (e.type === 'dwell' && localDay(e.ts, TZ) === date ? dwellMs(e.payload) : 0), 0),
        finished: finished.filter((f) => localDay(f, TZ) === date).length,
      });
    }
    return json({ days: out }, { headers: { 'cache-control': 'private, no-store' } });
  }

  async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const id = idOf(req);
    if (id && id !== 'testers') return UUID.test(id) ? days(id) : error(404, 'tester not found');
    return list(req);
  }

  async function POST(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return error(400, 'body must be JSON');
    }
    const db = deps.getDb();
    const id = idOf(req);
    const token = newInviteToken();
    if (id && id !== 'testers') {
      if (!UUID.test(id) || (raw as { action?: unknown })?.action !== 'link') return error(400, "body must be { action: 'link' }");
      const [row] = await db.update(testers).set({ tokenHash: hashToken(token), revokedAt: null }).where(eq(testers.id, id)).returning({ id: testers.id });
      return row ? json({ link: linkFor(req, token) }) : error(404, 'tester not found');
    }
    const body = NameSchema.safeParse(raw);
    if (!body.success) return error(400, 'body must be { name: 1-60 chars }');
    const [row] = await db.insert(testers).values({ name: body.data.name, tokenHash: hashToken(token), createdAt: deps.now() }).returning({ id: testers.id });
    return json({ id: row!.id, link: linkFor(req, token) }, { status: 201 });
  }

  async function DELETE(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const id = idOf(req);
    if (!UUID.test(id)) return error(404, 'tester not found');
    const [row] = await deps.getDb().update(testers).set({ revokedAt: deps.now() }).where(eq(testers.id, id)).returning({ id: testers.id });
    return row ? json({ ok: true }) : error(404, 'tester not found');
  }

  return { GET, POST, DELETE };
}

const h = makeTesters();
export const GET = h.GET;
export const POST = h.POST;
export const DELETE = h.DELETE;
