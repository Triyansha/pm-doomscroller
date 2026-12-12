// GET /api/join?t=<invite token>: a beta tester's personal link (docs/superpowers/specs/2026-12-10-beta-invites-design.md).
// Sets the tester cookie for a year and redirects to /?welcome=<their name> (the beta welcome cover greets them by it). Unknown or revoked → 401 after a 1 s delay.
import { REVOKED_MESSAGE, TESTER_COOKIE, UNLOCKED_COOKIE, testerByToken } from '../auth.js';
import { error, withDeps, type Deps } from '../http.js';

const ONE_YEAR = 60 * 60 * 24 * 365;

export function makeJoin(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const token = new URL(req.url).searchParams.get('t') ?? '';
    const row = await testerByToken(deps.getDb(), token);
    if (!row || row.revokedAt) {
      await deps.sleep(1000); // slows guessing
      return error(401, row ? REVOKED_MESSAGE : 'This invite link is not valid');
    }
    const attrs = `Max-Age=${ONE_YEAR}; Path=/; Secure; SameSite=Lax`;
    const headers = new Headers({ location: `/?welcome=${encodeURIComponent(row.name)}`, 'cache-control': 'no-store' });
    headers.append('set-cookie', `${TESTER_COOKIE}=${token}; ${attrs}; HttpOnly`);
    headers.append('set-cookie', `${UNLOCKED_COOKIE}=1; ${attrs}`);
    return new Response(null, { status: 302, headers });
  };
}

export const GET = makeJoin();
