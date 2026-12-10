# PM Doomscroller — backlog

The single list of what's planned. Owner decides; Claude keeps it current.

## How features move (agreed 2026-12-09)

1. **Capture**: the 🐣 feedback button in the app (saved with story, slide and screen), plus anything said in chat.
2. **Daily triage (~10 min, end of day)**: say "feedback review". Claude pulls the day's notes
   (`npx tsx --env-file=.env.local tools/feedback.ts`), groups them into **bug / tweak / feature idea**
   with your words quoted, and you give each a verdict: **now / next / later / no**.
3. **Backlog**: every decided item gets a row below: problem, your quotes, size (S/M/L), status, decided date.
4. **Build, sized to the work**
   - **S (small)**: fixed in batches → tests → preview for your review → you ship.
   - **M / L (medium, large)**: short design you approve → plan → build with a review after every step → preview for your review → you ship.
   - Every code change goes through `docs/release-process.md`: you see it on a preview before it goes live.
5. **Close the loop**: shipped items move to *Shipped*; their feedback notes are marked `shipped`.

**Rules**
- Bugs go ahead of features.
- Anything that raises the monthly AI bill by more than ~$5 needs the owner's OK first.
- One medium/large feature in flight at a time.

## Now
| # | Item | Type | Size | From | Decided |
|---|------|------|------|------|---------|

## For tonight's review
| # | Item | Type | Size | From |
|---|------|------|------|------|
| R1 | Mind-map slide heading "The whole argument on one map" sounds AI-written; use plain wording like "What you'll see in this deep dive". Owner: *"That is very AI."* Affects netflix-discover, netflix-wbd, agent-commerce, plus a writing-guide rule for new stories | tweak | S | 🐣 2026-12-09 11:03, netflix-discover slide 2 |
| R2 | iPhone home-screen app: top menu hidden under the notch, extra empty space at the bottom. Must look right both from the home-screen icon and in Safari (safe-area insets, standalone mode) | bug | S | 🐣 2026-12-09 13:42, linear-ci-bottleneck slide 11 |
| R3 | Tap a technical term (e.g. "CI") to see a short definition. Open question: where to draw the line on which words get one | feature | M | 🐣 2026-12-09 13:36, linear-ci-bottleneck slide 7 |
| R4 | Home button that jumps back to the top of the feed, to find a story scrolled past | feature | S | 🐣 2026-12-09 13:49, openai-gpt61-sol-pricing slide 1 |
| R5 | Replace the "Are you ready for the debate?" ending with something else, maybe a short product-focused quiz at the end. Owner wants to brainstorm | feature | M | 🐣 2026-12-09 14:06, reddit-login-wall slide 44 |
| R6 | 44 stories failed the phone layout check (audit_failed); find the common cause | bug | ? | audit results 2026-12-09 |
| R8 | Evening run 2026-12-09 stalled in triaging: page extraction (many 10 s timeouts) used the whole 240 s budget and no cron tick comes until morning. Restarted by hand. Fix idea: a follow-up tick ~15 min after each slot, or keep extraction from eating the triage budget | bug | S | run log 2026-12-09-18 |
| R7 | 16 stories still fail after repair (mostly word limits); 26 can't be repaired slide by slide | bug | ? | repair run 2026-12-09 |

## Next
| # | Item | Type | Size | From | Decided |
|---|------|------|------|------|---------|

## Later
| # | Item | Type | Size | From | Decided |
|---|------|------|------|------|---------|
| L1 | Auto-add sources discovered through pasted links to the library | feature | M | build review | 2026-12-09 |
| L2 | Time-in-app can double-count with two tabs open | bug | S | build review | 2026-12-09 |
| L3 | Cache the feed on the phone if first load gets slow | tweak | M | build review | 2026-12-09 |
| L4 | Full content-security policy | tweak | S | build review | 2026-12-09 |

## No
| # | Item | Why | Decided |
|---|------|-----|---------|

## Shipped
| # | Item | Shipped |
|---|------|---------|
| S1 | Every story (PDFs too) aims for 40–50 slides | 2026-12-09 |
| S2 | Stories never leave the feed until finished (pinned by tests) | 2026-12-09 |
| S3 | 🐣 feedback button + this process | 2026-12-09 |
