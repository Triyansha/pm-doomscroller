// Error text that is safe to log or store for the PDF paths (Task 24 review). A database error's
// message carries the failed query's params (drizzle's DrizzleQueryError: "Failed query: ...
// params: ..."), which on these paths hold story JSON, the PDF-derived batch result and lint
// reports. So never the message or params: only the error's class name, the Postgres SQLSTATE or
// HTTP status when present, and a fixed description for known codes.

const KNOWN: Record<string, string> = {
  '23505': 'unique violation',
  '23503': 'foreign key violation',
  '23502': 'not-null violation',
  '23514': 'check violation',
  '22P02': 'invalid input syntax',
  '40001': 'serialization failure',
  '40P01': 'deadlock',
  '57014': 'query cancelled',
  '53300': 'too many connections',
  P0001: 'raised exception',
  ECONNRESET: 'connection reset',
  ETIMEDOUT: 'timed out',
  ECONNREFUSED: 'connection refused',
};

const TOKEN = /^[A-Za-z0-9_]{1,40}$/;
const token = (v: unknown): string | undefined => (typeof v === 'string' && TOKEN.test(v) ? v : undefined);

/** "DrizzleQueryError 23505 (unique violation)", "APIError 529", "TypeError". Never the message. */
export function safeErr(e: unknown): string {
  if (!(e instanceof Error)) return `non-error ${typeof e}`;
  const cause = (e as { cause?: unknown }).cause as { code?: unknown; name?: unknown } | undefined;
  const code = token(cause?.code) ?? token((e as { code?: unknown }).code);
  const status = (e as { status?: unknown }).status;
  const parts = [token(e.name) ?? 'Error'];
  if (code) parts.push(KNOWN[code] ? `${code} (${KNOWN[code]})` : code);
  else if (cause instanceof Error && token(cause.name) && cause.name !== e.name) parts.push(`cause ${cause.name}`);
  if (typeof status === 'number' && Number.isInteger(status)) parts.push(String(status));
  return parts.join(' ');
}
