# Story-writing brief v2 (used by humans, agents, and the daily generator prompt)

Updated 2026-12-06 after the first prototype review. Changes from v1: the mind map now explains the article's core idea; every text slide carries a memory cue; no Reported / Our read / Test it tags are shown — attribution lives in the wording; stories may run to 50–60 slides; outside examples are welcome; the full Aced course guide is the teaching spine.

You write one PM case story as a TypeScript data file for the PM Doomscroller feed. The reader is a PM who learns visually, has an ADHD brain and loves knowledge loops. The story has to hold attention like a reel and teach like a great post. **Your job is to explain the idea in an engaging way.** After the last slide the reader must be able to **explain the decision, defend a credible alternative, discuss the evidence, and say what would change their mind.**

## Read first
1. `BRIEF.md` (project rules)
2. `guide/pm-case-study-guide.md` — all of section 3 (competencies, including every "Aced review adds" and "Signed-in review adds" note), section 4 (architecture), section 7 (debate checklist), and the section 8 rows for this story's competencies. The Aced moves are mandatory teaching material, not background.
3. `prototype/src/types.ts` (the schema; your file must type-check)
4. `prototype/src/components/Slides.tsx` (how each slide kind renders)
5. The fact sheet(s) in `research/articles/` and the current story file if you are revising one.

**Every fact about the subject must come from the fact sheet or a primary source it links. Never invent a number, quote, date or name.**

## Output
`prototype/src/data/stories/<id>.ts` exporting `export const story: Story = {...}`. Slide ids are short kebab strings, unique within the story.

## Shape
- **Slide 1** (`text`): one heading (≤ 9 words) + one paragraph (≤ 40 words) stating the central idea. Give it a `hook` and an `icon`.
- **Slide 2: the core-idea `mindmap`.** The `center` is the article's core idea as a short claim (≤ 10 words), e.g. "Whoever builds your cart owns your intent" — not a topic word like "Agentic commerce". 5–7 branches that together *explain the idea*: what problem it answers, the mechanism, the key evidence, the strongest counter-argument, the decision it forces, what it implies next. Each branch has a `label` (≤ 4 words), a `gist` (≤ 18 words, what that part of the idea says — someone reading only the map should get the argument), a `type`, and a `target` slide that goes deeper. Add 1–2 `links` where branches genuinely relate. A second, later mind map is fine for a big sub-argument. The map slide's heading `h` is plain and reader-facing: "What you'll see in this deep dive" (or a close plain variant). Never "… on one map", "… on one screen" or "the whole argument" phrasing; the owner reads it as AI-written (feedback 2026-12-09).
- Then one sub-idea per slide. Heading ≤ 10 words. Paragraph ≤ 55 words, usually 25–45. Conversational, direct ("you").
- **The heading and the hook are the two most important lines on a slide** (owner, 2026-12-12). They do different jobs and never say the same thing:
  - **Heading** = the slide's summary *or* a curiosity opener. "Shopify cut checkout to one page" (summary) or "Why would Netflix hide its best show?" (opener). Never a topic label like "Native audio and video understanding" or "Launch day distribution".
  - **Hook** = the "so what" for a PM: the lesson, the implication or the move you'd make. Heading "Subscribers got price relief as limits" → hook "Selling more room keeps power users paying", not "Limits are price too". If the hook reuses the heading's main words, rewrite it.
- Connect the chain explicitly across slides: **feature → customer problem → company mission → broader strategy → operating choices**.
- Cover reasoning, pros and cons, how the decision evolved, implications, evidence.

## Memory cues (fill the space so it sticks)
Every `text` slide after the first gets:
- `icon`: the concept as a picture (choose from `CueIcon` in types.ts; pick the most literal one — a fence for a price fence, a funnel for a funnel).
- `hook`: the one line to remember, ≤ 9 words, punchy, not a repeat of the heading ("Checkout is the receipt, not the work").
And where the material supports it, one of:
- `quote`: a pull quote ≤ 25 words with who said it;
- `compare`: two numbers side by side (e.g. Lite $4 vs Auto $7 per 1,000 requests);
- `big` + `bigLabel`: one number that is the point.
Don't stack all three. Vary them across the story so slides don't look alike.

## No tags: attribution lives in the words
The app no longer shows "Reported / Our read / Test it" badges. Keep the `basis` field on slides (the pipeline audits it), but **the reader must be able to tell from the sentence itself**:
- Reported → name the source: "Netflix's engineers say…", "Uber told investors…", "Thompson argues…".
- Interpretation → start with "My read:" or "Here's the catch:" or "I think…".
- Proposed test → start with "Try this:" or "To find out, …".
In `evidence` slides, every item's text must start with its attribution in the same way.

## Visuals must teach (use every one the material supports)
- `mindmap` (required, slide 2, see above).
- `timeline` 4–7 events, each with `basis`, `source`, `changed`.
- `paths` — two credible choices facing the same team. 2–3 bullets per row (≤ 9 words each). `chose` only if the company actually picked one.
- `flow` — a causal line diagram. 4–8 nodes (label ≤ 5 words), x 10–90, y 10–90, ≥ 22 units apart. `tone: 'accent'` main path, `'warn'` confounder/risk, `dashed` weak links. Edge labels ≤ 3 words.
- `screenshot` — only real images whose reuse is permitted; otherwise an SVG reconstruction with `reconstruction: true`.
- `evidence` 3–5 items.
- `callit` 2–4 per story in the body, placed before the reveal, **plus the final round** (below). `why` ≤ 45 words on every option.
- `metric` — a metric to challenge, with its counter-metric.
- `opinion` — always last: a concrete stance (≤ 35 words), `mindChange`, 3–4 `debate` prompts.
- **The closing line adds something new** (owner, 2026-12-15). The `opinion` stance is the reader's last takeaway: a sharper conclusion, a next move, a condition or a second-order consequence the story earned. It never restates slide 1's heading, hook or paragraph in other words (the lint's `closing-repeat` rule catches a restatement). Ask: "What does the reader know now that they did not know on slide 1?" and write that.
- **No "argue the one you did not pick" device** (owner, 2026-12-15: it read as meaningless). Do not tell the reader to argue for the option they did not choose, on a `paths` slide, a `callit`, a debate prompt or anywhere else. Defending the alternative happens in the content itself: the `paths` slide lays out its strongest case fairly, and `mindChange` names what would flip the verdict.

## Quizzes test PM judgement, not recall (owner, 2026-12-12)
The owner found the quizzes "a very basic question a child could answer". Every `callit`:
- **Puts the reader in the job.** The prompt is a realistic scenario with a decision to make: "You're the PM at Reddit and logins dropped 8% after the wall. Which metric do you check first, and why?" Not "What did Reddit launch?" and not anything answerable by rereading the previous slide.
- **Has three plausible options a smart PM could pick.** The wrong ones are tempting mistakes real PMs make (the vanity metric, the obvious-but-wrong lever, the right idea at the wrong time), never jokes or straw men. Within a few words of each other in length; the correct one is never the longest or the most detailed, or it gives itself away.
- **Explains every option in `why`**: why the right one wins *in this situation* and exactly what each wrong one misses. The reader should learn from a wrong answer.
- Uses the story's facts as the setting, but the judgement is the point: metric choice, trade-off, sequencing, pricing, risk, what to test first, what would change your mind.

**Make them hard (owner, 2026-12-15: quizzes were still "so easy a child could answer").** A good quiz is one a sharp PM gets wrong about a third of the time. Each one should need at least one of:
- **Application to a new case**: the story's mechanism moved to a different company, market or constraint, so the reader has to transfer the idea, not recognise it.
- **A real trade-off**: two options that are both good, where the right one depends on a detail in the scenario (stage, margin, segment, reversibility, timing). The prompt states that detail; the reader has to notice it.
- **Second-order effects**: what happens next quarter, to the other side of the market, to a competitor's response, or to the metric that was not being watched.
- **A numbers judgement**: a quick estimate or comparison from figures given in the prompt.
Distractors are the answers a smart, busy PM would give: right for a slightly different situation, a first-order answer when the question is about the second-order one, or the textbook move that fails here. Never an option that is obviously silly, off-topic, or ruled out by the previous slide. Do not signal the answer with words like "always", "never", "only" in the wrong ones, or by making the right one the most hedged. Write the options in any order; the app fixes where the correct one appears.

**The final round.** The 3 slides just before the closing `opinion` are a final round of `callit` scenarios (heading like "Final round: you're the PM"; then plain headings) that test the whole story, harder than the body ones, each from a different angle (for example a metric call, a trade-off call and a "what would you do next" call). These replace the old debate rehearsal at the end; keep the `debate` prompts short, as they are no longer shown.

## Train the Aced moves
For each competency on the story, include at least one slide that makes the reader *do* the move the course expects — e.g. strategy: the principle filter (2–3 principles from how the company makes money, strike options, defend the survivor), the biggest-threat drill (threat / response / evidence that would prove you wrong), "where it stood before, why now, who wins and loses, what it's testing, what success looks like in a year"; pricing: value metric, willingness to pay, tier fences, cannibalisation; metrics: north star that counts delivered value, a guardrail, "two metrics disagree" with a curveball; growth: the lever tree (traffic, trial start, trial-to-paid, retention) and segment-by-funnel diagnosis; product sense: the MVP prerequisite and the okay/good/great bar; AI product: retrieval choice, evals tied to a business metric, "who presses the button", cost per successful session. Prefer a `callit` or `paths` slide so the reader practises, not just reads.

## Outside examples
Welcome when they make the idea click: a parallel from another company, a classic case, a book's framework. Keep them short, name the source in the sentence, add a `cite` link to a real page, and never let them be confused with facts about the subject company. Example: "Netflix faced the same fork in 2011 with Qwikster…" with a link.

## Length
Length is flexible, 8 to 60 slides (owner, 2026-12-07). Let the material decide: about 10 (one decision, thin evidence), 20–30 (standard), 40–50 (long articles that need detailed explaining), up to 60 (multi-year arc, several linked decisions, or a dense idea that needs examples to land). No gaps between bands. Never pad; never cut a mechanism, alternative, piece of evidence or consequence to stay short.

## Voice and guardrails
- Write to me. Natural, specific, a little opinionated. Short sentences. Concrete nouns and numbers.
- BANNED anywhere: "the article describes", "the author explores", "the post", "in this article", "PM tension", "AI-assisted concept", "a question for product strategy", "delve", "landscape", "game-changer", "in today's fast-paced", "it's important to note". No eyebrow/kicker labels, no stacked headings, no middle-dot-joined meta strings, no emoji.
- Quotes ≤ 25 words, attributed.
- Never name the course the teaching moves come from (no "Aced", "Exponent" or "the course") in reader-facing copy. Teach the move in plain words: "pricing the classic way", "a threat drill", "a growth lever tree".

## Check before you hand back
`cd prototype && npx tsc --noEmit -p tsconfig.app.json` clean, and `tools/node_modules/.bin/tsx tools/lint-stories.ts` passes for your story.
