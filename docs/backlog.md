# PM Doomscroller — backlog

The single list of what's planned. Owner decides; Claude keeps it current.

## How features move (agreed 2026-12-09)

1. **Capture**: the 🐣 feedback button in the app (saved with story, slide and screen), plus anything said in chat.
2. **Daily triage (~10 min, end of day)**: say "feedback review". Claude pulls the day's notes
   (`npx tsx --env-file=.env.local tools/feedback.ts`), groups them into **bug / tweak / feature idea**
   with your words quoted, and you give each a verdict: **now / next / later / no**.
3. **Backlog**: every decided item gets a row below: problem, your quotes, size (S/M/L), status, decided date.
4. **Build, sized to the work**
   - **S (small)**: fixed in batches → tests → deploy → "what changed" note.
   - **M / L (medium, large)**: short design you approve → plan → build with a review after every step.
5. **Close the loop**: shipped items move to *Shipped*; their feedback notes are marked `shipped`.

**Rules**
- Bugs go ahead of features.
- Anything that raises the monthly AI bill by more than ~$5 needs the owner's OK first.
- One medium/large feature in flight at a time.

## Now
| # | Item | Type | Size | From | Decided |
|---|------|------|------|------|---------|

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
