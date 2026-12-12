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
| X3 | "Read" mark (check + Read, muted) by the slide counter on stories you finished | feature | S | owner 2026-12-10 | owner: only finished stories; on preview, owner tests before main |
| X4 | App icon C (mind-map node): favicon.svg + iPhone home-screen icon + 192/512 install icons | feature | S | owner 2026-12-10 | owner picked C; on preview, owner tests before main |

## For tonight's review
| # | Item | Type | Size | From |
|---|------|------|------|------|

## Next
| # | Item | Type | Size | From | Decided |
|---|------|------|------|------|---------|
| X1 | End-of-story quiz replaces "Are you ready for the debate?": 2–3 questions in mixed styles (multiple choice, flashcards), fun; needs a short design first since it changes how stories are written (was R5) | feature | M | 🐣 14:06 | 2026-12-09, owner: "exactly a 2-3 question quiz in different styles… keep it fun" |
| X2 | 16 stories still failing after repair, 26 not repairable slide by slide (was R7) | bug | ? | repair run | 2026-12-09 |

## Later
| # | Item | Type | Size | From | Decided |
|---|------|------|------|------|---------|
| L1 | Auto-add sources discovered through pasted links to the library | feature | M | build review | 2026-12-09 |
| L2 | Time-in-app can double-count with two tabs open | bug | S | build review | 2026-12-09 |
| L3 | Cache the feed on the phone if first load gets slow | tweak | M | build review | 2026-12-09 |
| L4 | Full content-security policy | tweak | S | build review | 2026-12-09 |
| L5 | Refresh business models after each earnings season (Feb, May, Aug, Nov): `tools/business-model.ts --dry-run`, then `--yes --slugs …`, `npm run build:companies`, preview, ship. Owner says "refresh business models". An automatic quarterly job is v2 | chore | S | business-model plan | 2026-12-12 |

## No
| # | Item | Why | Decided |
|---|------|-----|---------|
| X5 | Count reading N slides toward the streak | owner keeps the rule: a day counts when a story is finished | 2026-12-10 |
| R3 | Tap a technical term for a definition | owner: "ignore" | 2026-12-09 |

## Shipped
| # | Item | Shipped |
|---|------|---------|
| S1 | Every story (PDFs too) aims for 40–50 slides | 2026-12-09 |
| S2 | Stories never leave the feed until finished (pinned by tests) | 2026-12-09 |
| S3 | 🐣 feedback button + this process | 2026-12-09 |
| S4 | Layout fixes: reduced-motion transition bug, slide fit steps, diagram tiers; 47 blocked stories re-checked | 2026-12-10 (fd9408b) |
| S5 | iPhone home-screen app: notch space + 10px, thinner bottom band | 2026-12-10 (fd9408b) |
| S6 | Catch-up crons so a run that runs out of time finishes the same evening | 2026-12-10 (fd9408b) |
| S7 | Map heading "What you'll see in this deep dive" (310 live stories renamed) + writing rule | 2026-12-10 (fd9408b) |
| S8 | 🏠 home button; cost moved from the top bar into Profile | 2026-12-10 (fd9408b) |
| S9 | TLDR AI, Product, Hardware (robotics), Fintech followed by the articles they link to | 2026-12-10 (fd9408b) |
| S10 | Repo made public (GitHub Actions minutes); new commits use the no-reply email | 2026-12-10 |
