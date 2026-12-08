// The ONLY Vercel function (Task 24b; Hobby allows at most 12 per deployment). vercel.json
// rewrites every /api/(.*) here; server/router.ts matches the public path and lazily loads the
// handler from server/routes/. Add new endpoints to ROUTES there, never as files under api/
// (tools/check-function-count.mjs fails CI if api/ holds more than this one file).
import { makeRouter } from '../server/router.js';

const route = makeRouter();

export const GET = route;
export const HEAD = route;
export const POST = route;
export const PUT = route;
export const PATCH = route;
export const DELETE = route;
