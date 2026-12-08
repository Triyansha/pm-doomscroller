// GET /api/unlock?key=<OWNER_KEY>: sets the owner cookie for a year and redirects to /.
import { OWNER_COOKIE, ownerCookieValue, safeEqual } from '../server/auth';
import { error, withDeps, type Deps } from '../server/http';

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
    const cookie = `${OWNER_COOKIE}=${ownerCookieValue(ownerKey)}; Max-Age=${ONE_YEAR}; Path=/; HttpOnly; Secure; SameSite=Lax`;
    return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': cookie, 'cache-control': 'no-store' } });
  };
}

export const GET = makeUnlock();
