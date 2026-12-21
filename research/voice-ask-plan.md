# Ask by voice: "do we have a story on this?" (design, 2026-12-21)

Owner, 2026-12-21: "a voice icon on the top right of the app where I just share a topic or latest news and if
you already have a story on it you surface that if not then you find a story and surface that." Owner only.
Picked option A: when nothing matches, find an article and write a short version on the spot; the full story
follows at the next run.

## Goals / non-goals
- Goal: say a topic or a headline, and be reading a story within ~2 minutes at most (seconds when we have one).
- Non-goals: testers never see the button; no spoken reply (the app does not talk back); no new sources.
- Anti-goals: an invented story (facts still only from the found article), a surprise bill.

## Approaches considered
- **A. Write a short version now, full story at the next run** (picked): fast enough, cheap, full depth later.
- B. Find now, write at the next run: cheapest, but you wait hours.
- C. Write the full story now: 3–5 min wait, the 300 s function limit forces a batch, ~2x the cost.

## How it works
1. **Button.** A mic icon at the top right of the strip, shown only when signed in as the owner. Tap → a sheet
   with live dictation (the phone's built-in speech recognition) and a text box to type instead. Send.
2. **Match** (`POST /api/ask`, owner only). One Haiku call compares what you said with every published story
   (id, first heading, subjects, date) and returns up to 3 that are really about it. A clear match → the
   app opens it; the other matches show as "also about this". ~$0.01.
3. **No match → an ask job** (new `ask_jobs` table, stepped by the app polling `GET /api/ask/:id` every few
   seconds, the same lease pattern as PDF jobs):
   - *finding*: Sonnet with web search (up to 3 searches) picks the best recent article on the topic (newest,
     a real report rather than an aggregator, not paywalled). Checked like a pasted link (safe fetch, robots.txt,
     paywall rule). You see its headline and publisher within ~15 s.
   - *writing*: fetch and extract the article, store it as an item, write an 8–10 slide story with the storytime
     arc (standard API, streamed), lint, one repair try. Published at once as a private story (only you), opened
     for you.
   - The article is also queued like a pasted link, so the next 8 a.m. / 6 p.m. run writes the full story
     through the normal pipeline (layout audit included, visible to testers like any story). When that
     publishes, the quick private version is retired.
4. **Failure cases**: nothing good found → "couldn't find a solid article on that", try other words; article
   can't be read or is paywalled → the next-best result; story fails lint twice → you get the article link.

## Cost guard
~$0.15–0.35 per new topic (search + 10-slide story), $0.01 per match. At most 10 new topics a day, and skipped
when month-to-date + worst case would pass the monthly cap. Ledger kind 'ask'.

## My calls (correct any)
- The full story from your topic becomes a normal public story at the next run, like a pasted link.
- Dictation uses the phone's own speech recognition; typing works everywhere.
- "Recent" means the last 30 days unless you name a date or an older event.

## Checks before you see it
Unit tests (match, every job step with a fake model, auth: testers get 403, daily cap), typecheck, full suite,
`npm run preview` smoke, then a real run on the test app: one topic we have, one we don't.
