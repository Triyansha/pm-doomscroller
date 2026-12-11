# Beta testers by personal invite link — design

## Why
The owner likes the app as it is and wants a few beta testers using it. Today it is owner-only:
one secret unlock link (`/api/unlock?key=OWNER_KEY`) sets the `pmds_owner` cookie; every API
route calls `requireOwner` and acts as user `owner`.

## Decided by the owner
- Testers **read and play only**: feed, stories, slides, quiz, XP/streak/badges, bookmarks, their own progress.
- Testers **cannot add content** (no link paste, PDF upload, publication add) and never see the owner's
  private PDF stories, the spending sheet, run controls, the layout audit or the library writeback.
- Sign-in is a **personal invite link** per tester, created and revoked by the owner in the app.

## Approaches considered
1. **Personal invite link** (chosen): reuses the owner cookie mechanism; no email service, no passwords.
   Lost device → owner re-sends or re-creates the link.
2. Email sign-in code: self-serve re-login, but needs an email provider and an allow-list.
3. Google sign-in: one tap, but a Google developer project and consent screen — too much for a small beta.

## Design
- **Table `testers`**: `id` (uuid), `name`, `token_hash` (sha256 of the invite token; the token itself is
  never stored), `created_at`, `revoked_at`, `last_seen_at`. Migration is additive only.
- **Invite link**: `/api/join?t=<random 32-byte token>`. It sets an httpOnly cookie `pmds_tester` =
  HMAC(token) and redirects to the app. The link keeps working (re-sendable for a new phone) until revoked.
- **Auth**: `requireUser(req)` returns `{ userId: 'owner', role: 'owner' }` or
  `{ userId: 'tester:<id>', role: 'tester' }` (revoked → 401 "This invite was turned off").
  Read-and-play routes (feed, story, reader, events, state, feedback, export of own data) use `requireUser`;
  everything else stays `requireOwner`. Testers' events and state are stored under their own `userId`,
  so progress, XP and streaks are separate per person already.
- **Private content**: for testers, feed/story/reader/company exclude stories whose source has
  `visibility = 'private'`.
- **App UI for testers**: hide the + (add) tab, spending link, run/admin controls. Feedback stays,
  tagged with the tester's name so the owner sees who said what.
- **Owner UI**: profile → "Beta testers": add a name → link copied to clipboard (shown once);
  a list with last seen and a "Turn off" button. Each tester row shows **time in the app** (this week
  and all time, summed from their `dwell` events, the same measure as the owner's own weekly time in
  `shared/metrics.ts`), **stories finished**, and **days active**; tapping a row shows the same figures by day.
- **Not in scope**: tester-to-tester features (leaderboards), email, passwords, testers adding content.

## Left to the builder
Exact route list per role (audit every `requireOwner` call), cookie lifetime (one year, like the owner's),
and the empty state for a revoked or unknown link.
