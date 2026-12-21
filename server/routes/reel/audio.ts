// Reel audio (owner, 2026-12-20). The voice is rendered outside Vercel (Kokoro does not fit in a function)
// by the reel voice worker, then stored here as a private blob; the app plays it through GET.
//
// POST /api/reel/audio?id=<story id>: Bearer AUDIT_SECRET only. Body: the mp3 (at most 3 MB). Header
//   x-reel-timing: JSON { voice, duration, lines: [{ start, end }] } with one entry per reel line. Stores the
//   file at reel/<row id>-<tag>.mp3 (tag = a hash of the bytes) and writes json.reel.audio. 404 when the
//   story is not published or has no reel; 400 on a bad body or timing.
// GET /api/reel/:id/audio: the mp3, for signed-in viewers; testers only for non-private stories (as
//   /api/story/:id). Range requests are answered (Safari needs them to play audio). Cached for a year:
//   a new render gets a new tag, and the story JSON names the tag the client should ask for.
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { requireAudit, requireUser } from '../../auth.js';
import { stories } from '../../db/schema.js';
import { error, json, withDeps, type Deps } from '../../http.js';
import { publicOnly } from '../feed.js';
import { REEL_AUDIO_MAX_BYTES, reelBlobPath, vercelReelBlob, type ReelBlob } from '../../reel.js';
import { ReelAudioSchema, type ReelAudio } from '../../../shared/reel.js';

export interface ReelAudioDeps extends Deps {
  blob: ReelBlob;
}
let blob: ReelBlob | undefined;
const withReelDeps = (d: Partial<ReelAudioDeps> = {}): ReelAudioDeps => ({ ...withDeps(d), blob: d.blob ?? (blob ??= vercelReelBlob()) });

const TimingSchema = ReelAudioSchema.omit({ tag: true });

/** The :id segment: the router passes path params as ?id=; fall back to the path. */
function storyIdOf(req: Request): string {
  const url = new URL(req.url);
  const q = url.searchParams.get('id');
  if (q) return q;
  const m = url.pathname.match(/\/api\/reel\/([^/]+)\/audio/);
  return m ? decodeURIComponent(m[1]!) : '';
}

async function readBody(req: Request, max: number): Promise<Uint8Array | null> {
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
}

export function makeReelAudio(d: Partial<ReelAudioDeps> = {}) {
  const deps = withReelDeps(d);

  async function POST(req: Request): Promise<Response> {
    const auth = requireAudit(req);
    if (auth !== true) return auth;
    const id = storyIdOf(req);
    if (!id) return error(400, 'missing story id');
    let timing: Omit<ReelAudio, 'tag'>;
    try {
      const t = TimingSchema.safeParse(JSON.parse(req.headers.get('x-reel-timing') ?? ''));
      if (!t.success) return error(400, `bad x-reel-timing: ${t.error.issues[0]?.path.join('.')} ${t.error.issues[0]?.message}`);
      timing = t.data;
    } catch {
      return error(400, 'x-reel-timing must be JSON');
    }
    const db = deps.getDb();
    const [row] = await db
      .select({ id: stories.id, json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), eq(sql`${stories.json}->>'id'`, id)))
      .limit(1);
    if (!row?.json.reel) return error(404, 'no published story with a reel');
    if (timing.lines.length !== row.json.reel.lines.length) return error(400, `timing has ${timing.lines.length} lines, the reel ${row.json.reel.lines.length}`);
    const bytes = await readBody(req, REEL_AUDIO_MAX_BYTES);
    if (!bytes) return error(413, 'audio is over 3 MB');
    // an mp3 starts with an ID3 tag or a frame sync
    const mp3 = bytes.length > 3 && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0));
    if (!mp3) return error(400, 'body is not an mp3');
    const tag = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    await deps.blob.put(reelBlobPath(row.id, tag), bytes);
    const audio: ReelAudio = { ...timing, tag };
    await db.update(stories).set({ json: sql`jsonb_set(${stories.json}, '{reel,audio}', ${JSON.stringify(audio)}::jsonb)` }).where(eq(stories.id, row.id));
    return json({ id, tag });
  }

  async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    const id = storyIdOf(req);
    if (!id) return error(400, 'missing story id');
    const [row] = await deps
      .getDb()
      .select({ id: stories.id, json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), eq(sql`${stories.json}->>'id'`, id), auth.role === 'tester' ? publicOnly : undefined))
      .limit(1);
    const tag = row?.json.reel?.audio?.tag;
    if (!row || !tag) return error(404, 'no reel audio');
    const got = await deps.blob.get(reelBlobPath(row.id, tag));
    if (!got) return error(404, 'no reel audio');
    const all = new Uint8Array(await new Response(got.stream).arrayBuffer());
    const headers: Record<string, string> = {
      'content-type': 'audio/mpeg',
      'cache-control': 'private, max-age=31536000, immutable',
      'accept-ranges': 'bytes',
    };
    const range = req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
    if (range && (range[1] || range[2])) {
      const size = all.length;
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(size - 1, end);
      if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
      return new Response(all.slice(start, end + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
    }
    return new Response(all, { status: 200, headers: { ...headers, 'content-length': String(all.length) } });
  }

  return { POST, GET };
}

// The router wants one module per method set: POST /api/reel/audio is server/routes/reel/upload.ts.
export const GET = makeReelAudio().GET;
