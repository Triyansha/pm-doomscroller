# Beta Testers (Personal Invite Links) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner invite read-and-play beta testers by personal link, revoke them, and see each tester's time in the app.

**Architecture:** A `testers` table stores sha256(invite token). `/api/join?t=` sets an httpOnly `pmds_tester` cookie; `requireUser` resolves owner or tester. Read-and-play routes accept either and act as the caller's own `userId` (`tester:<uuid>`); everything else stays owner-only. The feed tells the client the viewer's role so the UI hides owner-only controls.

**Tech Stack:** Vercel function router, Drizzle + Neon (pglite in tests), React (prototype/), vitest.

**Spec:** docs/superpowers/specs/2026-12-10-beta-invites-design.md

## Global Constraints
- Testers read and play only: never `submit`, `pdf/*`, `cost`, `runs`, `run`, `submissions`, `audit/*`, feedback GET.
- Testers never see a story with `json.private === true`, nor reader text from a `visibility = 'private'` source.
- The raw invite token is never stored or logged; the DB holds `sha256(token)` hex.
- Migration is additive only (release `migrate_additive`).
- Owner sign-in (`/api/unlock`) behaves exactly as before.
- Revoked tester → 401 `This invite was turned off`.

## Review Focus
1. Revoked tester with a live cookie → every API call 401 at once.
2. Owner cookie and tester cookie both present → owner wins.
3. Tester opens a private story id directly (`/api/story/:id`) → 404.
4. Garbage or unknown `t` on `/api/join` → 401 after the 1 s guessing delay, no cookie set.
5. Two testers' events never fold into each other's state.

---

### Task 1: Schema and auth
**Files:** Modify `server/db/schema.ts`, `server/auth.ts`; Create `drizzle/0011_*.sql` (db:generate); Test `tests/server/auth-testers.test.ts`
- [ ] Table `testers(id uuid pk, name text not null, token_hash text not null unique, created_at, revoked_at, last_seen_at)`; `feedback.user_id text` (nullable).
- [ ] `hashToken(token: string): string` (sha256 hex), `newInviteToken(): string` (32 random bytes, base64url).
- [ ] `requireUser(req, db, now): Promise<Viewer | Response>` where `Viewer = { userId: string; role: 'owner' | 'tester'; name?: string; testerId?: string }`; owner cookie first, then `pmds_tester`; refreshes `last_seen_at` at most every 5 min.
- [ ] Tests: owner wins; tester resolves to `tester:<id>`; revoked → 401 message; unknown → 401.

### Task 2: Join and tester admin routes
**Files:** Create `server/routes/join.ts`, `server/routes/testers.ts`; Modify `server/router.ts`; Test `tests/server/testers.test.ts`
- [ ] `GET /api/join?t=` → 302 `/` with `pmds_tester` (HttpOnly, 1 year) + `pmds_unlocked=1`; bad token → sleep 1 s, 401.
- [ ] `GET /api/testers` (owner) → `{ testers: [{ id, name, createdAt, revokedAt, lastSeenAt, weekMs, totalMs, finished, activeDays }] }`.
- [ ] `POST /api/testers {name}` (owner) → 201 `{ id, link }`, link = `<origin>/api/join?t=<token>`; `POST /api/testers/:id {action:'link'}` re-issues a fresh link (old one stops working); `DELETE /api/testers/:id` sets `revoked_at`.
- [ ] `GET /api/testers/:id` (owner) → `{ days: [{ date, ms, finished }] }` for the last 14 LA days.
- [ ] Tests: create → join → feed works; revoke → feed 401; re-issue → old link 401; stats sum dwell ms for that tester only.

### Task 3: Read-and-play routes accept testers
**Files:** Modify `server/routes/{feed,story,state,events,metrics,export,reader,feedback}.ts`, `server/routes/company/timeline.ts`; Test additions in `tests/server/testers.test.ts`
- [ ] Swap `requireOwner` → `requireUser` in those routes; feedback POST stores `user_id`.
- [ ] Testers: feed/story/timeline exclude `json.private`; reader 404 for private sources.
- [ ] Feed response gains `viewer: { role, name? }`.
- [ ] Tests: tester feed lacks a private story the owner sees; tester `/api/story/<private id>` 404; tester events land under `tester:<id>`.

### Task 4: Client
**Files:** Modify `prototype/src/{api.ts,main.tsx,App.tsx}`, `prototype/src/components/Sheets.tsx`; Create `prototype/src/components/TestersSheet.tsx`; styles in `prototype/src/styles.css`; Test `tests/client/testers.test.tsx`
- [ ] `role` from the feed reaches App; testers don't see the + button or the spending link.
- [ ] Owner profile → "Beta testers" button → TestersSheet: add by name (link copied to clipboard and shown once), list with time this week / all time, stories finished, days active, last seen, "New link", "Turn off"; tap a row → 14-day breakdown.
- [ ] Tests: tester role hides + and spending; owner sheet lists testers and posts a new one.

### Task 5: Verify and preview
- [ ] `npm test`, `npm run typecheck`, `npm run preview`; owner tests on the preview; ship only on "ship it".
