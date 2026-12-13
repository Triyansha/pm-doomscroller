# Glass chrome, direction D1, Midnight Volt: build plan

**Goal:** replace the app's top bar and its chrome colours with direction **D1** from `research/liquid-glass-mockups/index.html` ("Direction D: no bottom bar", variant D1), in the **Midnight Volt** palette. The owner chose this on 2026-12-12: "I like D1 and midnight volt, build the test app with it." It ships to the test app (build/v1 preview) only, and goes live only after the owner says so.

**The mockup is the spec.** Match its D1 screens:
- feed over a light story and over a dark story, with the lane tag
- menu open, owner and tester versions
- the Companies page
- a company page
- Profile
- the feedback sheet
- welcome with the first-run hint
- the 360px phone
- the Chrome and Mac frames

Its "glass system" section gives the material tokens. The "What changes in the build" notes (D in Chrome) give the positioning.

## Decisions (from the owner, across this conversation)
- **D1:**
  - A thin glass top strip holds the app name in full on the left, a streak chip (flame + level ring; tapping it opens Profile), and a menu button on the top right.
  - There is no bottom bar.
  - The current top bar goes, including its ☰, 🏠, filter sliders, the + button and the always-visible lanes row.
- **Menu:**
  - **On a phone:** the strip grows down into a glass panel sized to its contents. Rows, in order: Profile summary (streak, xp, level), the All · Companies · Blogs lane switch, Feed (jump to the newest story), Companies, Add (owner only), then owner rows for Spending this month and Beta testers. Tap outside it or press Esc to close.
  - **On a computer (wider than 768px):** a dropdown about 340px wide, anchored to the button, with the existing keyboard shortcuts listed at the bottom.
  - **Testers** get no Add row and no owner rows, and they see 3 entries where the mockup shows tabs.
- **Companies becomes a full page,** not the old sheet. It has search plus the company tiles, uses the existing companies list and the existing filter and company-page behaviour, and has Back in the strip.
- **Lane tag:** when a lane is on, a small glass tag under the strip reads "Companies only" or "Blogs only", with an × that clears it. On a computer it sits inside the strip.
- **Tapping the app name** jumps to the newest story, which is what the Home button does today.
- **The 🐣 duckling** stays floating at bottom left, sitting in the footer row: `bottom: max(12px, env(safe-area-inset-bottom))`. It keeps the company-page duckling behaviour that has already shipped.
- **Glass follows each story's colours.** The strip and panel tint is taken from the story paper on screen (the active story's theme variables), using light or dark glass to match the paper. On chrome pages (Companies, Profile, the company page) the glass uses the palette chrome.
- **Cards stay solid.** That covers story slides, business-model cards and timeline nodes, using the shared radii and soft shadow from the glass system.
- **Midnight Volt tokens** (oklch) replace `--chrome`, `--chrome-2`, `--chrome-ink`, `--chrome-muted`, `--chrome-rule` and `--signal` in `prototype/src/styles.css`, plus the extras below:
  - **Surfaces:** chrome 13% 0.035 275 · chrome-2 19% 0.042 275 · card 18% 0.042 275 · tile 25% 0.048 275
  - **Text and lines:** ink 96% 0.01 260 · muted 74% 0.035 270 · rule 29% 0.045 275
  - **Accent on dark glass:** signal 86% 0.14 198, with text on it 17% 0.035 275
  - **Accent on light glass:** signal 50% 0.1 205, with text on it 98% 0.006 200
  - **Streak flame:** 80% 0.16 70 on dark, 58% 0.16 60 on light

  Use the light-glass accent wherever the glass sits over a light paper.
- **Welcome:** keeps its current content and styling, plus a one-time hint pointing at the menu, as in the mockup.
- **Accessibility:**
  - Text contrast at least 4.5:1 and controls at least 3:1, in both glass bands.
  - Every target at least 44px.
  - Focus rings stay visible.
  - Under `prefers-reduced-transparency` the glass becomes a solid tint, and the same happens in browsers without `backdrop-filter`. Use the `-webkit-` prefix too.
  - With reduced motion, the menu opens without animation.
- **Safe areas:**
  - The strip sits at `top: env(safe-area-inset-top)`, plus the existing home-screen gap.
  - The menu panel's `max-height` is `calc(100dvh - strip - 24px)`, scrolling inside if needed.
  - `100dvh` and `viewport-fit=cover` stay as they are.

## Out of scope
- The other 10 palettes and a theme switcher.
- Swipe gestures for the menu.
- The rejected filter-button row from commit 4dc9c4a, which D replaces.

## Done means
- Tests are updated and new ones written for:
  - the strip: name never truncated, streak chip opens Profile;
  - the menu: owner rows versus tester rows, the lane switch, Esc and outside-tap close it;
  - the Companies page;
  - the lane tag and its ×;
  - tapping the name jumps to newest;
  - the duckling still works on the feed and company pages.
- `npx vitest run` passes, and both `tsc` checks are clean.
- `tools/audit.mjs` and `tools/a11y.mjs` are updated for the new chrome and report 0 issues at 390x844 and 360x640, run locally as CI does.
- Screenshots at 360, 390 and 1280 compared against the mockup.
