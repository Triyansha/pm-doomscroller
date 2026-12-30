# Changelog

Releases of the live app, newest first. Written by `npm run ship`.

## 2026-12-29 16:09 PST — 8793107
- Merge main (library and company data from story runs) into build/v1
- e2e: the menu button's label now starts with Menu (Quick top bar)
- audit: follow the Quick top bar; keep Space Grotesk on the chrome only
- app: rename to Quick with the TV logo and design system F in aqua
- research: Boom round 2 directions (D midnight glass, E paper, F arcade) with company logo tiles
- research: menu, article type filter and All companies directions (A lane bar, B bottom dock, C chip rail)
- ask: remove ask-by-voice (owner, 2026-12-28: "I don't want the voice note feature")
- research: 5 new papers a day from AlphaSignal, outside the story budget
- triage: never skip a link the owner pasted (it always becomes a story)
- ask: bring ask-by-voice back to build/v1 after the storytime release (reverts 4127a24)
- docs: changelog for release c4349d4

## 2026-12-21 20:46 PST — c4349d4
- Merge main (run library data) into build/v1
- release: hold back ask-by-voice so only the storytime trial ships (tree = 374c4fb)
- cost sheet: show $0.00 for a spend line the server did not send
- research: ask-by-voice design and plan; storytime sample after repair
- ask: bound re-billing, pasted-link rules, cheaper retire (final review fixes)
- ask: keep stepping the job after the sheet closes
- ask: mic button and sheet (owner only)
- ask: routes
- ask: a quick version over 10 slides gets one rewrite, then fails
- ask: job that finds an article and writes a quick storytime story
- ask: find an article for a question
- ask: match a question to published stories
- ask: ask_jobs table and ledger kind
- stories: storytime arc (7 beats of tension and release) for the next 10 stories and their short versions
- docs: changelog for release d2ffe37

## 2026-12-21 09:39 PST — d2ffe37
- research: keep the reels plan and prototype while reels are on hold
- Revert "reels: every new story gets a 60-second narrated 3D reel, with a Read | Watch switch"
- Revert "reels: bar labels ride above the bars, clear of the captions"
- Revert "reels: the 'Reel coming soon' chip sits top left, off the footer buttons"
- reels: the 'Reel coming soon' chip sits top left, off the footer buttons
- reels: bar labels ride above the bars, clear of the captions
- Merge origin/main (library updates) into build/v1
- reels: every new story gets a 60-second narrated 3D reel, with a Read | Watch switch
- tools: write-short --since <date> to catch up stories published after a date
- stories: every new story gets a short version
- docs: changelog for release 0cbbb92

## 2026-12-17 11:19 PST — 0cbbb92
- Merge origin/main (library updates) into build/v1
- stories: short version (10 slides max) with a Deep dive switch
- docs: changelog for release 5cf4332

## 2026-12-16 15:44 PST — 5cf4332
- Merge origin/main (library updates) into build/v1
- test: no-generation case uses the new $150 cap
- budget: monthly cap $150; triage accepts reports about no company
- docs: changelog for release 86a6b95

## 2026-12-15 11:35 PST — 86a6b95
- merge main (library runs) into build/v1
- business models for the 41 newly added companies (Block, Rivian, Slack, Waymo…), so every company page has revenue and overview; tools/run-now.ts starts a story run immediately
- slides: scroll any real overflow (fit slack 2px); layout audit clean at 360x640
- Merge branch 'worktree-agent-a46e408e495b806e7' into build/v1
- Merge branch 'worktree-agent-a2e1d2cc3e5c76bf2' into build/v1
- Company marks and freshness: missions as taglines, FIS, logos for every company story, stale-story tools
- fix: tap left/right between slides, company Back controls, opening the right story, slide bookmarks, newest-first feed, big figures fit
- research papers: queue arXiv full-text pages, not abstracts
- Merge branch 'worktree-agent-aac3aef8cd5160e04' into build/v1
- feed delta cache, Research lane, paper explainers, quiz order and story-writing fixes
- docs: changelog for release 8a9a633

## 2026-12-14 22:51 PST — 8a9a633
- research: arXiv explainer mockups (skateboard-robot story with Mobbin-backed animations, ladder, board)
- merge main (library runs) into build/v1
- docs: changelog for release daa1ed6

## 2026-12-13 15:32 PST — daa1ed6
- links: every added link is ingested, and its log row has a button listing the stories it led to
- business models: all 55 companies; the fix step gets repair rules and a second round
- docs: changelog for release d591c17

## 2026-12-13 09:00 PST — d591c17
- business models: 49 companies (44 new, pilot five refreshed); logo test allows the monogram fallback
- docs: changelog for release d4d8fe7

## 2026-12-12 19:35 PST — d4d8fe7
- test(e2e): open Add from the menu (the + button moved into the glass menu)
- research: glass D1 build screenshots at 360, 390 and 1280
- welcome: shorter menu step; shot-glass reads oklch papers
- gates: audit, a11y and contrast check the glass strip, menu, pages and both glass bands
- test: glass D1 strip, menu, lane tag, Companies page, name tap and duckling
- feat: glass D1 chrome in Midnight Volt (strip, menu, tags, Companies and Profile pages)
- plan: glass D1 Midnight Volt build plan
- research: glass direction D (menu at top right, no bottom bar), 11 palettes, D in Chrome
- research: glass A in five palettes, and A in Chrome vs the home-screen app
- research: Liquid Glass redesign mockups, three directions across every screen
- feat: Companies | Blogs row opens from a filter button in the top bar
- library: follow the 10 new startups' own company blogs (owner-approved companies, 2026-12-12)
- docs: changelog for release 989e1f8

## 2026-12-12 15:13 PST — 989e1f8
- feat: pilot business models (Amazon, Figma, Netflix, OpenAI, Exa); finishing a story survives an added final round
- merge feature/new-companies into build/v1
- chore: refresh the 390px build screenshots
- feat(business): tools/business-model.ts generator with dry run, caps and validation
- test(layout,a11y): audit and a11y gates open a company page with a business model
- feat(company): business-model section on company pages (round 3)
- feat(business): bundle library/business models with inlined Simple Icons 13.21.0 paths
- feat(business): BusinessModelSchema with source refines; Amazon and Exa fixtures from round 3
- chore: regenerate company data from library/companies and library/publications
- library: 20 fast-growing startups (owner-approved 2026-12-12), no new blogs; plan for the company business-model page
- fix: a11y gate no longer opens the removed self-check; requiz can resume past a finished batch; research: business-model mockups (rounds 1-3), sources proposal, quiz sample
- feat: feedback duckling on company pages, notes saved against the company
- feat: scenario quizzes and a final round, heading/hook rules, Companies | Blogs filter
- fix: newest arrivals on top, open at the top when they're unseen; invite carries the tester's name
- docs: changelog for release 15edcde

## 2026-12-11 10:26 PST — 15edcde
- merge main (run data) into build/v1
- feat: beta welcome tip to add the app to the home screen
- style: beta welcome centered, no boxes
- feat: lighter beta welcome: one-line playful points
- feat: beta welcome cover that greets each tester by name
- docs: changelog for release d8f9fbc

## 2026-12-10 23:41 PST — d8f9fbc
- fix: offline with no saved role shows the owner view; a11y covers the Beta testers sheet
- feat: beta testers by personal invite link
- docs: beta testers by personal invite link (design and plan)
- fix: TLDR issues dated midnight UTC were outside every run's window
- test: writeback tests start from the curated library, not run-added submissions
- merge: run data from main (library writeback 2026-12-10-18)
- feat: "Read" mark on finished stories; new app icon (mind-map node) at every size
- docs: backlog X3 read-before mark, X4 app icon, X5 streak rule
- docs: backlog, shipped fd9408b
- docs: changelog for release fd9408b

## 2026-12-10 08:58 PST — fd9408b
- ci: allow a manual CI run (bot commits do not trigger one)
- chore: regenerate company data from library/companies and library/publications
- feat: follow TLDR AI, Product, Hardware (robotics) and Fintech by the articles they link to
- fix: more room above the top bar in the home-screen app; cost moves into Profile
- fix: layout fixes for blocked stories, iPhone notch, home button, catch-up cron
- docs: backlog R8, evening run stalled in triaging
- docs: backlog items from today's feedback for tonight's review
- docs: changelog for release d846f79

## 2026-12-09 16:57 PST — d846f79
- test: swipe test scrolls to a story before waiting for it to draw
- docs: owner approves in chat, Claude ships
- chore: preview-then-ship release process

