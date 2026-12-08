// GET /api/unlock?key=<OWNER_KEY>: sets the owner cookie for a year and redirects to /.
import { OWNER_COOKIE, UNLOCKED_COOKIE, ownerCookieValue, safeEqual } from '../server/auth.js';
import { error, withDeps, type Deps } from '../server/http.js';

const ONE_YEAR = 60 * 60 * 24 * 365;

export function makeUnlock(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const ownerKey = process.env.OWNER_KEY;
    if (!ownerKey) return error(500, 'OWNER_KEY is not set');
    const key = new URL(req.url).searchParams.get('key') ?? '';
    if (!safeEqual(key, ownerKey)) {
      await deps.sleep(1000); // slows guessing
      return error(401, 'This is a private app');
    }
    const attrs = `Max-Age=${ONE_YEAR}; Path=/; Secure; SameSite=Lax`;
    const headers = new Headers({ location: '/', 'cache-control': 'no-store' });
    headers.append('set-cookie', `${OWNER_COOKIE}=${ownerCookieValue(ownerKey)}; ${attrs}; HttpOnly`);
    // Readable by the client (not a credential): lets this browser fall back to bundled stories
    // when the API is unreachable. Without it, any failure shows only the private card.
    headers.append('set-cookie', `${UNLOCKED_COOKIE}=1; ${attrs}`);
    return new Response(null, { status: 302, headers });
  };
}

export const GET = makeUnlock();
