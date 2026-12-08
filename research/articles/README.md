# Article fact sheets (prototype source set)

Eight real pieces published 2025-12-01 to 2026-12-06. They cover five subject companies: **OpenAI, Anthropic, Netflix, Uber, Exa**. The Stratechery pieces also cover Amazon, Meta, Stripe, Shopify and Warner Bros. Each sheet keeps **Reported** facts (tied to a source section) separate from our **Interpretation**. All dates were checked against page metadata or the on-page dateline. Research gathered 2026-12-06.

| # | File | Piece | Publisher (type) | Date | Subject | Why it's a strong case |
|---|------|-------|------------------|------|---------|------------------------|
| 1 | [stratechery-agent-questions.md](stratechery-agent-questions.md) | "2026.49: Agent Questions" plus its free lead Article "Agentic Commerce and Cart Construction" | Stratechery (independent) | 2026-12-04 (Article 2026-11-30) | Anthropic/Claude as agent; Amazon, Meta | Required piece. Agent business models compared head-to-head: ads in agent (Amazon), take rate (Meta Muse), paid agent, feed ads outside the agent. Real cart data ($433.73 across two stores) and Stripe/Shopify Black Friday numbers. |
| 2 | [openai-chatgpt-ads-approach.md](openai-chatgpt-ads-approach.md) | "Our approach to advertising and expanding access to ChatGPT" (+ test updates, $1B run-rate post) | OpenAI (primary) | 2026-01-16 | OpenAI | A pricing and packaging decision (ads only on Free and $8 Go) with a full public timeline: principles, U.S. test, metrics, 40+ countries, $1B run rate in under 200 days. |
| 3 | [anthropic-claude-ad-free.md](anthropic-claude-ad-free.md) | "Claude is a space to think" | Anthropic (primary) | 2026-02-04 | Anthropic | The opposite of #2. Anthropic calls it "a choice with tradeoffs" and explains its incentive reasoning. Ideal for a side-by-side decision-paths visual with OpenAI. |
| 4 | [netflix-engineering-ai-discover.md](netflix-engineering-ai-discover.md) | "Engineering AI Discover" (+ newsroom launch post 2026-11-03) | Netflix TechBlog (primary) | 2026-11-17 | Netflix | Seven explicit design decisions, each with the alternative rejected: LLM-does-everything vs. governed harness, sync vs. async, rules in prompts vs. code. A recommendations product moving from silent ranking to steerable discovery. |
| 5 | [stratechery-netflix-hollywood-end-game.md](stratechery-netflix-hollywood-end-game.md) | "Netflix and the Hollywood End Game" | Stratechery (independent, free) | 2025-12-08 | Netflix (+ WBD, Paramount) | Aggregation theory applied to a $72.0B equity deal, then reversed: Netflix declined to match Paramount on 2026-02-26 ("nice to have... not a must have"). Strong "what would change your mind" material. |
| 6 | [uber-q3-2026-av-commercialization.md](uber-q3-2026-av-commercialization.md) | Uber Q3 2026 Prepared Remarks | Uber IR (primary) | 2026-11-04 | Uber | Marketplace design for AVs: open platform vs. concentrated bets, a utilization math chain (30% more trips → ~23% lower fixed cost per trip), a four-quarter timeline, and Uber's "selective" stance on third-party agents. |
| 7 | [exa-3-lite-pricing.md](exa-3-lite-pricing.md) | "Introducing Exa 3.0" (+ changelog) | Exa (primary) | 2026-10-19 | Exa | Search API positioning and pricing: same index at $4 Lite vs. $7 Auto, tiers simplified, add-ons bundled. A full 2025–2026 pricing changelog shows how the decision evolved. |
| 8 | [a16z-investing-in-exa.md](a16z-investing-in-exa.md) | "Investing in Exa" | a16z (investor analysis; **not neutral, led the round**) | 2026-05-20 | Exa | The strategic thesis behind #7: a cost/latency/comprehensiveness "Pareto frontier" for agent search, and full-stack vs. wrapper. Pair it with Exa's own Series C post and later revenue data. |

## Cross-links worth turning into cards
- **Ads vs. no ads in AI assistants:** #2 vs. #3, judged by #1 (Thompson argues a paid agent "limits the market").
- **Agents as a distribution channel:** #1 (cart construction), #6 (Uber works with third-party agents only "selectively"), #8/#7 (search built for agents).
- **Recommendations as the moat:** #5 (Netflix raises the value of IP through distribution) → #4 (AI Discover, GenRec).

## Embedding / reuse summary
- Embeddable cross-origin: only Stratechery (no framing headers) and the Uber q4cdn PDF. Stratechery's Terms still restrict public display, so use excerpts of at most 40% with attribution and a link.
- Blocked: OpenAI (CSP `frame-ancestors 'none'`), Anthropic (`SAMEORIGIN`), Exa (`DENY`), a16z (`DENY`), Netflix newsroom (`SAMEORIGIN`). The Netflix TechBlog returns 403 to automated fetch (`SAMEORIGIN` on the 403).
- Image reuse that looks permitted: only Netflix newsroom press assets, under the Netflix Media Center licence (display unaltered, professional use). Everything else needs permission, or an original reconstruction labelled as such.

## Known gaps
- No Lenny's Newsletter piece qualified. The closest is the Netflix CPTO episode (2026-07-19), which is about org and culture, not a product decision, and its transcript is paywalled (`audience: only_paid`).
- The Stratechery analyses of ChatGPT ads (2026-01-20, 2026-09-15) are fully paywalled; only teasers are recorded.
- The Netflix–WBD $2.8B termination fee and the Paramount deal size are secondary-only. The Anthropic Super Bowl ad wording and Altman's reaction are secondary-only.
- Uber supplemental slides and investor.uber.com were blocked (403). Uber newsroom asset terms were not retrieved.
- Anthropic's website or brand terms page could not be fetched, so its image reuse is unverified.
- TechBlog images were not visually inspected. Descriptions come from captions and placement.
