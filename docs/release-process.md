# Release process (owner decision 2026-12-09)

**Rule: every feature build or fix to the app's code is reviewed by the owner on a preview before it goes live.**
New stories from the 8 a.m. / 6 p.m. runs, the backfill and story repairs are data, not code: they skip this.

## Flow

1. **Build on staging.** Claude works on `build/v1`, runs the tests, commits, and pushes `build/v1`
   (never `main`). Vercel builds a private preview of that branch; GitHub runs CI on it.
2. **Get it ready: `npm run preview`.** Refuses unless the branch is clean and pushed. It then:
   - waits for CI to pass,
   - waits for the preview build,
   - applies new database migrations (additive only: no DROP, RENAME, type changes or deletes),
   - smoke-tests the preview (page, locked feed, unlock, feed, cost, state, feedback),
   - prints what changed and puts the preview unlock link on the clipboard.
3. **Owner reviews** at https://pm-doomscroller-git-build-v1-triya2.vercel.app on the phone (sign in to
   Vercel if asked), and leaves notes with the 🐣 button or in chat. Claude fixes them and repeats step 2.
4. **Owner approves in chat** ("looks good, ship it"); Claude then runs `npm run ship -- <commit>` with the
   commit `npm run preview` printed. Claude never ships a build the owner has not approved. Refuses if
   `build/v1` moved since that commit, or if any check above fails. Then it:
   - fast-forwards `main` (which Vercel publishes),
   - smoke-tests the live app, and asks Vercel to roll back to the previous release if that fails,
   - records the release in `docs/CHANGELOG.md`.

Previews share the live database and keys: what you do in a preview (reading, feedback, pasting a link,
uploading a PDF) is real. That is why migrations must only add.

## Permissions

- Claude may push `build/v1`, and may publish `build/v1:main` through `npm run ship` (owner decision
  2026-12-09: the allow rule for `git push origin build/v1:main` stays), but only after the owner
  approves that exact preview build in chat.
- Emergency (the live app is broken and a review would take too long): Claude asks in chat, says what
  breaks and what the fix is, and the owner decides whether to ship without a preview review.
