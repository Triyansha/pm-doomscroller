// Normalize and dedupe (TD §4.2): exact URL, exact content hash, near-duplicate simhash.
import { createHash } from 'node:crypto';
import { and, asc, eq, gte, isNotNull, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { items } from '../db/schema.js';
import { fromDbSimhash, toDbSimhash } from '../db/simhash-codec.js';
import { bands, hamming, simhash64 } from '../../shared/simhash.js';

type ItemInsert = typeof items.$inferInsert;
/** An item ready to insert; status, dup_of and the band columns are decided by dedupeItem. */
export type ItemCandidate = Omit<ItemInsert, 'id' | 'status' | 'dupOf' | 'simhash' | 'simhashB0' | 'simhashB1' | 'simhashB2' | 'simhashB3'> & {
  /** Unsigned 64-bit simhash (shared/simhash), or null for an item with no text. */
  simhash: bigint | null;
};
export type DedupeResult = 'new' | 'duplicate' | 'near_duplicate';

/** Near-duplicates are only looked for among items fetched this recently. */
export const NEAR_DUP_WINDOW_MS = 30 * 24 * 3_600_000;

/**
 * Hamming threshold for a near-duplicate: SIMHASH_MAX_DISTANCE, default 3 (TD §4.2, tune on real
 * data). Candidates come from four 16-bit bands, which only guarantees finding every match up to
 * distance 3; above that, matches that share no band are missed (more bands would be needed).
 */
export function simhashMaxDistance(): number {
  const n = Number.parseInt(process.env.SIMHASH_MAX_DISTANCE ?? '', 10);
  return Number.isFinite(n) && n >= 0 && n <= 64 ? n : 3;
}

/**
 * Texts shorter than this aren't fingerprinted: a feed's short description is often boilerplate
 * shared by unrelated posts, so hashing it would hide real articles as duplicates. Such items are
 * keyed by URL alone until extraction (Task 14) supplies the full text.
 */
export const MIN_FINGERPRINT_WORDS = 50;

/** Whitespace and case folding before hashing. */
export const foldText = (t: string): string => t.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * content_hash (SHA-256 hex of the folded text) and simhash of an item's text. Both null when
 * the text has fewer than MIN_FINGERPRINT_WORDS words, so the item skips the content and
 * near-duplicate checks.
 */
export function fingerprint(text: string | null | undefined): { contentHash: string | null; simhash: bigint | null } {
  const folded = foldText(text ?? '');
  const words = folded.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  if (words < MIN_FINGERPRINT_WORDS) return { contentHash: null, simhash: null };
  return { contentHash: createHash('sha256').update(folded).digest('hex'), simhash: simhash64(folded) };
}

/** How long extracted or feed text is kept on an item: text_expires_at = fetched_at + 30 days (TD §4.3). */
export const TEXT_TTL_MS = 30 * 24 * 3_600_000;

type Classified = { status: DedupeResult; dupOf: string | null };

/**
 * Exact content hash, then near-duplicate simhash (bands, last 30 days) against stored items.
 * `selfId` excludes an already-stored item from its own comparison, and any copy pointing at it,
 * so re-classifying an original never makes it a duplicate of itself.
 */
async function classify(
  db: Db,
  f: { contentHash: string | null; hash: bigint | null; fetchedAt: Date },
  selfId?: string,
): Promise<Classified> {
  const notSelf = (c: { id: string; dupOf: string | null }) => !selfId || (c.id !== selfId && c.dupOf !== selfId);
  if (f.contentHash) {
    const same = await db
      .select({ id: items.id, dupOf: items.dupOf })
      .from(items)
      .where(eq(items.contentHash, f.contentHash))
      .orderBy(asc(items.fetchedAt), asc(items.id));
    const hit = same.find(notSelf);
    if (hit) return { status: 'duplicate', dupOf: hit.dupOf ?? hit.id };
  }
  if (f.hash !== null) {
    const b = bands(f.hash);
    const since = new Date(f.fetchedAt.getTime() - NEAR_DUP_WINDOW_MS);
    const candidates = await db
      .select({ id: items.id, dupOf: items.dupOf, simhash: items.simhash, fetchedAt: items.fetchedAt })
      .from(items)
      .where(
        and(
          or(eq(items.simhashB0, b[0]), eq(items.simhashB1, b[1]), eq(items.simhashB2, b[2]), eq(items.simhashB3, b[3])),
          isNotNull(items.simhash),
          gte(items.fetchedAt, since),
        ),
      );
    const max = simhashMaxDistance();
    let best: { id: string; dupOf: string | null; d: number; at: number } | null = null;
    for (const c of candidates) {
      if (!notSelf(c)) continue;
      const d = hamming(f.hash, fromDbSimhash(c.simhash!));
      const at = c.fetchedAt.getTime();
      if (d <= max && (!best || d < best.d || (d === best.d && at < best.at))) best = { id: c.id, dupOf: c.dupOf, d, at };
    }
    if (best) return { status: 'near_duplicate', dupOf: best.dupOf ?? best.id };
  }
  return { status: 'new', dupOf: null };
}

/** The simhash columns for a hash (null clears them). */
function simhashColumns(hash: bigint | null) {
  const b = hash === null ? null : bands(hash);
  return {
    simhash: hash === null ? null : toDbSimhash(hash),
    simhashB0: b?.[0] ?? null,
    simhashB1: b?.[1] ?? null,
    simhashB2: b?.[2] ?? null,
    simhashB3: b?.[3] ?? null,
  };
}

/**
 * Inserts `item` unless its normalized URL is already stored, and classifies it:
 *  - same normalized_url as a stored item → 'duplicate', nothing inserted (UNIQUE, ON CONFLICT DO NOTHING);
 *  - same content_hash → inserted with status 'duplicate', dup_of = the original;
 *  - simhash within simhashMaxDistance() of an item fetched in the last 30 days (candidates from
 *    the band indexes) → inserted with status 'near_duplicate', dup_of = the closest one's original;
 *  - otherwise inserted as 'new'.
 * dup_of always names an original (an item whose own dup_of is null), never a copy.
 * Callers must not run two dedupeItem calls concurrently (the fetch step inserts sequentially).
 */
export async function dedupeItem(db: Db, item: ItemCandidate): Promise<DedupeResult> {
  const [seen] = await db.select({ id: items.id }).from(items).where(eq(items.normalizedUrl, item.normalizedUrl)).limit(1);
  if (seen) return 'duplicate';
  const hash = item.simhash === null ? null : BigInt.asUintN(64, item.simhash);
  const { status, dupOf } = await classify(db, { contentHash: item.contentHash ?? null, hash, fetchedAt: item.fetchedAt ?? new Date() });
  const inserted = await db
    .insert(items)
    .values({ ...item, status, dupOf, ...simhashColumns(hash) })
    .onConflictDoNothing({ target: items.normalizedUrl })
    .returning({ id: items.id });
  return inserted.length ? status : 'duplicate';
}

/**
 * Re-fingerprints a stored item from new text (Task 14: the extracted text replaces the feed's)
 * and re-checks it for duplicates by the same rules as dedupeItem. Only an item still `new` is
 * reclassified; its content_hash and simhash columns are rewritten either way. Fewer than
 * MIN_FINGERPRINT_WORDS words keeps the item's current fingerprint. Not concurrency-safe (like dedupeItem).
 */
export async function refingerprintItem(
  db: Db,
  item: { id: string; status: string; fetchedAt: Date },
  text: string | null,
): Promise<DedupeResult | null> {
  const f = fingerprint(text);
  if (!f.contentHash) return null;
  const hash = BigInt.asUintN(64, f.simhash!);
  const cls: Classified | null = item.status === 'new' ? await classify(db, { contentHash: f.contentHash, hash, fetchedAt: item.fetchedAt }, item.id) : null;
  await db
    .update(items)
    .set({ contentHash: f.contentHash, ...simhashColumns(hash), ...(cls ? { status: cls.status, dupOf: cls.dupOf } : {}) })
    .where(eq(items.id, item.id));
  return cls?.status ?? null;
}
