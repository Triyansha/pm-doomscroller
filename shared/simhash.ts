// 64-bit simhash over 3-word shingles (TD §4.2). Pure JS (no node:crypto) so the client could
// use it too. Values are unsigned bigints in [0, 2^64); store them through server/db/simhash-codec.

/** Lowercased words (letters and digits, any script); whitespace and punctuation are dropped. */
const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

// Two independent 32-bit hashes (FNV-1a with different offset bases, then murmur3's fmix32 for
// avalanche) form the 64 bits of one shingle's fingerprint.
function hash32(s: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Simhash of `text` over 3-word shingles (a shorter text is one shingle). 0n for text with no words. */
export function simhash64(text: string): bigint {
  const w = words(text);
  if (!w.length) return 0n;
  const shingles = w.length < 3 ? [w.join(' ')] : w.slice(0, w.length - 2).map((_, i) => `${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  const v = new Int32Array(64);
  for (const s of shingles) {
    const lo = hash32(s, 0x811c9dc5);
    const hi = hash32(s, 0x9747b28c);
    for (let b = 0; b < 32; b++) {
      v[b] += (lo >>> b) & 1 ? 1 : -1;
      v[b + 32] += (hi >>> b) & 1 ? 1 : -1;
    }
  }
  let lo = 0;
  let hi = 0;
  for (let b = 0; b < 32; b++) {
    if (v[b]! > 0) lo |= 1 << b;
    if (v[b + 32]! > 0) hi |= 1 << b;
  }
  return (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
}

/** Number of differing bits between two 64-bit values. */
export function hamming(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let n = 0;
  while (x) {
    x &= x - 1n;
    n++;
  }
  return n;
}

/**
 * The four 16-bit bands, low band first. Two hashes within Hamming distance 3 share at least one
 * band exactly (pigeonhole), so near-duplicate candidates come from an equality lookup on any band.
 */
export function bands(h: bigint): [number, number, number, number] {
  const u = BigInt.asUintN(64, h);
  return [0n, 16n, 32n, 48n].map((s) => Number((u >> s) & 0xffffn)) as [number, number, number, number];
}
