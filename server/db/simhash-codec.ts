// Postgres bigint is signed 64-bit; an unsigned 64-bit simhash with the top bit set would overflow it.
// Store the two's-complement reinterpretation, and map back on read.
export const toDbSimhash = (h: bigint): bigint => BigInt.asIntN(64, h);
export const fromDbSimhash = (v: bigint): bigint => BigInt.asUintN(64, v);
