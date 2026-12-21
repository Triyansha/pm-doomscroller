import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import VALID from '../fixtures/stories/valid.json';
import { makeTestDb } from '../helpers/db';
import type { Db } from '../../server/db/client';
import { stories, testers } from '../../server/db/schema';
import { hashToken } from '../../server/auth';
import { makeReel, reelBlobPath, type ReelBlob } from '../../server/reel';
import { makeReelPending } from '../../server/routes/reel/pending';
import { makeReelAudio } from '../../server/routes/reel/audio';
import { makeRouter, ROUTES } from '../../server/router';
import type { Story } from '../../shared/schema';
import type { Reel } from '../../shared/reel';
import { goodScript } from './reel-fixture';

const SECRET = 'audit-secret-0123456789';
const KEY = 'test-owner-key-0123456789';
const NOW = new Date('2027-07-01T15:10:00Z');
const bearer = { authorization: `Bearer ${SECRET}` };
const OWNER = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const base = VALID as unknown as Story;
const reel = (): Reel => makeReel(base, goodScript(), 0);
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 10, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const timing = (n = goodScript().lines.length) => JSON.stringify({ voice: 'af_heart', duration: 55.2, lines: Array.from({ length: n }, (_, i) => ({ start: i * 4, end: i * 4 + 3.5 })) });

function memBlob(): ReelBlob & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    async put(p, b) { files.set(p, b); },
    async get(p) {
      const b = files.get(p);
      return b ? { stream: new Response(b).body!, size: b.length } : null;
    },
  };
}

let db: Db;
let blob: ReturnType<typeof memBlob>;
beforeEach(async () => {
  vi.stubEnv('AUDIT_SECRET', SECRET);
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
  blob = memBlob();
});
afterEach(() => vi.unstubAllEnvs());

async function insert(id: string, over: Partial<Story> = {}, status = 'published') {
  const [r] = await db.insert(stories).values({ json: { ...base, id, ...over }, status, publishedAt: NOW }).returning({ id: stories.id });
  return r!.id;
}
const rowOf = async (id: string) => (await db.select().from(stories).where(eq(sql`${stories.json}->>'id'`, id)))[0]!;
const pending = (req: Request) => makeReelPending({ getDb: () => db })(req);
const audio = () => makeReelAudio({ getDb: () => db, now: () => NOW, blob });
const upload = (id: string, body: BodyInit, headers: Record<string, string> = {}) =>
  audio().POST(new Request(`https://app.test/api/reel/audio?id=${id}`, { method: 'POST', headers: { ...bearer, 'x-reel-timing': timing(), ...headers }, body }));
const listen = (id: string, headers: Record<string, string> = { cookie: OWNER }) =>
  audio().GET(new Request(`https://app.test/api/reel/${id}/audio?id=${id}`, { headers }));

describe('GET /api/reel/pending', () => {
  it('needs AUDIT_SECRET', async () => {
    expect((await pending(new Request('https://app.test/api/reel/pending'))).status).toBe(401);
    expect((await pending(new Request('https://app.test/api/reel/pending', { headers: { cookie: OWNER } }))).status).toBe(401);
  });

  it('lists published, public stories with a reel and no audio', async () => {
    await insert('a', { reel: reel() });
    await insert('b', { reel: { ...reel(), audio: { voice: 'af_heart', duration: 1, lines: [], tag: 'x' } } });
    await insert('c'); // no reel yet
    await insert('d', { reel: reel(), private: true });
    await insert('e', { reel: reel() }, 'lint_failed');
    const body = (await (await pending(new Request('https://app.test/api/reel/pending', { headers: bearer }))).json()) as { reels: { id: string; reel: Reel }[] };
    expect(body.reels.map((r) => r.id)).toEqual(['a']);
    expect(body.reels[0]!.reel.lines.length).toBe(goodScript().lines.length);
  });
});

describe('POST /api/reel/audio', () => {
  it('needs AUDIT_SECRET', async () => {
    await insert('a', { reel: reel() });
    const res = await audio().POST(new Request('https://app.test/api/reel/audio?id=a', { method: 'POST', headers: { cookie: OWNER, 'x-reel-timing': timing() }, body: MP3 }));
    expect(res.status).toBe(401);
  });

  it('stores the mp3 privately and writes reel.audio with a tag', async () => {
    const row = await insert('a', { reel: reel() });
    const res = await upload('a', MP3);
    expect(res.status).toBe(200);
    const { tag } = (await res.json()) as { tag: string };
    expect(blob.files.get(reelBlobPath(row, tag))).toEqual(MP3);
    const json = (await rowOf('a')).json;
    expect(json.reel!.audio).toMatchObject({ voice: 'af_heart', duration: 55.2, tag });
    expect(json.reel!.lines.length).toBe(goodScript().lines.length); // the rest of the reel is untouched
    expect(json.slides.length).toBe(base.slides.length);
  });

  it('refuses bad timing, non-mp3 bodies, big bodies and stories without a reel', async () => {
    await insert('a', { reel: reel() });
    await insert('b');
    expect((await upload('a', MP3, { 'x-reel-timing': 'nope' })).status).toBe(400);
    expect((await upload('a', MP3, { 'x-reel-timing': timing(3) })).status).toBe(400);
    expect((await upload('a', new Uint8Array([1, 2, 3, 4, 5]))).status).toBe(400);
    expect((await upload('a', new Uint8Array(3 * 1024 * 1024 + 10).fill(0x49))).status).toBe(413);
    expect((await upload('b', MP3)).status).toBe(404);
    expect((await upload('zz', MP3)).status).toBe(404);
    expect(blob.files.size).toBe(0);
  });
});

describe('GET /api/reel/:id/audio', () => {
  async function voiced(id: string, over: Partial<Story> = {}) {
    await insert(id, { reel: reel(), ...over });
    expect((await upload(id, MP3)).status).toBe(200);
  }

  it('streams the mp3 to the owner, with a long private cache and byte ranges', async () => {
    await voiced('a');
    const res = await listen('a');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(res.headers.get('cache-control')).toContain('private');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MP3);
    const part = await listen('a', { cookie: OWNER, range: 'bytes=2-5' });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe(`bytes 2-5/${MP3.length}`);
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(MP3.slice(2, 6));
  });

  it('needs a viewer; testers get public stories only; no audio is a 404', async () => {
    await voiced('a');
    await voiced('mine', { private: true });
    await insert('silent', { reel: reel() });
    expect((await listen('a', {})).status).toBe(401);
    const token = 'tester-token-0123456789';
    await db.insert(testers).values({ name: 'Priya', tokenHash: hashToken(token) });
    const tester = { cookie: `pmds_tester=${token}` };
    expect((await listen('a', tester)).status).toBe(200);
    expect((await listen('mine', tester)).status).toBe(404);
    expect((await listen('mine')).status).toBe(200);
    expect((await listen('silent')).status).toBe(404);
  });

  it('is routed', async () => {
    const r = makeRouter(ROUTES);
    expect((await r(new Request('https://app.test/api/reel/pending'))).status).toBe(401);
    expect((await r(new Request('https://app.test/api/reel/audio', { method: 'GET' }))).status).toBe(405);
  });
});
