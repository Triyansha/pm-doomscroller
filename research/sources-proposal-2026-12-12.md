# Sources proposal: startups + strategy blogs

Checked 2026-12-12. I compared every candidate against `library/companies/` (35 companies) and `library/publications/`, so none of these is already followed.

**How the feeds were checked:** each feed URL was fetched with a script on 2026-12-12. "✅" means it returned valid RSS/Atom with items from the last 30 days, unless noted. "Words" is how much article text the feed itself carries: low numbers on Substack usually mean a paid post or a teaser only.

**How sure the growth numbers are:** the ARR figures are mostly self-reported by the company or estimated by Sacra, and none is audited. Where only a third-party estimate exists, the row says so.

---

## Part 1: Fast-growing startups (20, ranked by PM-story value)

| # | Startup | What it does | Growth evidence (source, date) | Why a PM cares | Feed |
|---|---|---|---|---|---|
| 1 | **Lovable** | Vibe-coding app builder | $400M ARR in Feb ([TC](https://techcrunch.com/2026/03/11/lovable-says-it-added-100m-in-revenue-last-month-alone-with-just-146-employees/), 2026-03), then $500M ([TC](https://techcrunch.com/2026/06/09/lovable-says-it-has-hit-500m-in-annualized-revenue-with-1-million-new-projects-a-week/), 2026-06), then $600M+ (co-founder at HumanX, 2026-09). Raised at $13.3B (2026-08) | Fastest to $100M ARR. 146 staff. Non-engineers now build software | ✅ https://lovable.dev/blog/rss.xml |
| 2 | **Sierra** | AI customer-service agents (Bret Taylor) | $100M ARR (2025-11), then $200M (2026-05), then $400M+, adding $150M in Q3 alone. $1.75B round at $30B ([CMSWire](https://www.cmswire.com/contact-center/sierra-hits-30b-valuation-on-175b-series-f/), 2026-11) | Outcome-based pricing (paid per resolved case), and agents replacing a whole SaaS category | ✅ https://sierra.ai/rss.xml (mixes customer stories with posts) |
| 3 | **Cognition** (Devin + Windsurf) | Autonomous coding agent | $492M ARR (2026-05). Valued at $26B, then $48B (2026-09), then **$78B** ([TC](https://techcrunch.com/2026/12/03/cognition-reaches-78b-valuation-just-3-months-after-hitting-48b/), 2026-12-03) | Agent vs. copilot, and an acqui-merger (Windsurf) as a growth strategy | ❌ none on cognition.com/blog. Fallback ✅ https://techcrunch.com/tag/cognition/feed/ |
| 4 | **Kalshi** | Regulated prediction markets | Annualized volume up from $52B to $178B in 6 months. $22B valuation ([Built In](https://builtin.com/articles/kalshi-raises-1b-22b-valuation-20260507), 2026-05), then $40B (2026-10). Talks at $65B reported (2026-11) | A new market category, regulation as a moat, and sports as the growth wedge | ⚠️ https://rss.beehiiv.com/feeds/35PHHnl72x.xml is Kalshi News, a markets newsletter (full text), not company strategy |
| 5 | **OpenEvidence** | AI answers for doctors, ad-supported | $100M+ annualized revenue in 2025 (CEO). $12B valuation ([TC](https://techcrunch.com/2026/01/21/openevidence-hits-12b-valuation-with-new-round-led-by-thrive-dst/), 2026-01). About $15B reported (2026-09, secondary sources) | Free to doctors, paid for by pharma ads. Unusual consumer-style go-to-market inside healthcare | ❌ none. Fallback ✅ https://techcrunch.com/tag/openevidence/feed/ (low volume) |
| 6 | **Suno** | AI music creation | About $300M ARR and 2M+ paid subscribers. $5.4B valuation ([Built In](https://builtin.com/articles/suno-raises-400m-series-d-54b-valuation-20260603), 2026-06) | Consumer AI subscription business, and a licensing deal with Warner while still being sued by the labels | ✅ https://suno.com/blog/rss.xml |
| 7 | **Granola** | AI meeting notes, moving into enterprise context | Valuation up 6x to $1.5B ([TC](https://techcrunch.com/2026/03/25/granola-raises-125m-hits-1-5b-valuation-as-it-expands-from-meeting-notetaker-to-enterprise-ai-app/), 2026-03) | Escaping a feature that's becoming a commodity. Bottom-up adoption turned into team sales | ✅ https://www.granola.ai/rss (heavy on SEO posts; filter them) |
| 8 | **Ramp** | Corporate cards + AI finance ops | Over $1B annualized revenue (2026-06), then $2B+ and cash-flow positive. $60B valuation ([Channel Insider](https://www.channelinsider.com/channel-business/news-ramp-60-billion-valuation-ai-spending-management/), 2026-10) | Revenue doubled in about 4 months while cash-flow positive. Shipping-velocity culture | ✅ https://engineering.ramp.com/feed.xml (engineering only. ramp.com/blog has no feed) |
| 9 | **Physical Intelligence** | Foundation models for robots | $5.6B valuation (2025-11), then about $11B (2026 spring). Talks at about $20B reported (2026-10, [Bloomberg Law](https://news.bloomberglaw.com/artificial-intelligence/ai-robotics-lab-in-talks-to-nab-1-billion-at-11-billion-value)) | The "GPT moment" for robotics. Pre-revenue, a bet on research | ❌ site returned 429 (couldn't check). Fallback ✅ https://techcrunch.com/tag/physical-intelligence/feed/ |
| 10 | **Harvey** | Legal AI | About $300M ARR (Sacra estimate, 2026-05). $15.5B valuation ([Harvey](https://www.harvey.ai/blog/harvey-raises-dollar550m-at-a-dollar155b-valuation-to-help-legal-teams-own-their-intelligence), 2026-09) | Vertical AI selling into the most conservative buyers (most of the AmLaw 100) | ❌ none on harvey.ai/blog. Fallback ✅ https://techcrunch.com/tag/harvey/feed/ (noisy) |
| 11 | **Legora** | Legal AI (Harvey's rival, Europe-born) | $1M to $100M ARR in 18 months, then to $200M+ in under 6 more. $8.8B valuation ([Bloomberg Law](https://news.bgov.com/artificial-intelligence/legal-ai-startup-legora-raises-funds-at-8-8-billion-valuation), 2026-10) | Pairs with Harvey: a two-player vertical race | ❌ none (legora.com/blog) |
| 12 | **Wispr Flow** | Voice dictation everywhere | $280M at $2B valuation ([TC](https://techcrunch.com/2026/08/17/wispr-raises-280m-at-2b-valuation-as-it-looks-beyond-dictation/), 2026-08). 375k Android waitlist sign-ups in under a week | "The text box is finished": a new input interface. Interesting consumer UX | ❌ none (wisprflow.ai/blog) |
| 13 | **Supabase** | Postgres backend for AI-built apps | $5B valuation (2025-10), then $10.5B ([TC](https://techcrunch.com/2026/06/05/supabase-doubles-valuation-to-10b-in-8-months/), 2026-06) | Picks-and-shovels business riding the vibe-coding wave. Open source as distribution | ✅ https://supabase.com/rss.xml |
| 14 | **fal** | Inference for image, video and audio models | About $200M ARR (2025-10), then about $800M (2026-09, reported). $16B valuation ([SiliconANGLE](https://siliconangle.com/2026/11/03/generative-media-inference-startup-fal-raises-1-3b-at-a-16b-valuation/), 2026-11) | The infrastructure behind every AI-video feature | ✅ https://blog.fal.ai/rss/ (full text, mostly technical) |
| 15 | **Replit** | AI app builder / agent IDE | $150M ARR (2025-09), then a $9B valuation ([SiliconANGLE](https://siliconangle.com/2026/03/12/vibe-coding-startup-replit-closes-400m-round-9b-valuation/), 2026-03). Targeting $1B ARR by end of 2026 | Pivot from education IDE to agent. Compare with Lovable | ✅ https://blog.replit.com/feed.xml |
| 16 | **Clay** | AI go-to-market data and workflows | About $150M ARR (Sacra, 2026-05). $7.1B valuation ([TNW](https://thenextweb.com/news/clay-raises-115m-series-d-7-1bn-valuation-wellington), 2026-09) | Created the "GTM engineer" role. Credit-based pricing | ✅ https://www.clay.com/blog/rss.xml |
| 17 | **OpenRouter** | One API across hundreds of LLMs | $1.3B valuation ([TC](https://techcrunch.com/2026/05/26/openrouter-more-than-doubles-valuation-to-1-3b-in-a-year), 2026-05). 3T+ tokens/day. Reports of a Stripe acquisition at $7–10B (unconfirmed) | Marketplace in the middle of the model market. Its public usage rankings | ✅ https://openrouter.ai/blog/feed.xml |
| 18 | **Mercor** | Expert marketplace that sells training data to AI labs | Run-rate went from $450M (2025-10) to about $2B gross ([Dealroom](https://dealroom.co/news/137121-mercor-doubles-to-2b-gross-revenue-run-rate-as-ai-labs-buy-expert-data/), 2026-10). Last priced round $10B ([TC](https://techcrunch.com/2025/10/27/mercor-quintuples-valuation-to-10b-with-350m-series-c/)) | A labor marketplace for the AI era | ❌ none (mercor.com/blog returns 403) |
| 19 | **Figure AI** | Humanoid robots | $39B valuation ([Figure](https://figure.ai/news/series-c), 2025-09). No 2026 round confirmed | Hardware hype vs. real deployments | ❌ none (figure.ai/news) |
| 20 | **Gamma** | AI presentations and sites | $100M ARR, profitable, about 50 staff. $2.1B valuation ([BusinessWire](https://www.businesswire.com/news/home/20251110805751/en), 2025-11) | Capital-efficient product-led growth. Sacra says "AI slides" is collapsing into a feature | ❌ none (gamma.app/insights returns 403) |

**Best picks if you only want ones with real feeds:** Lovable, Sierra, Suno, Supabase, Replit, Clay, OpenRouter, fal, Granola.

---

## Part 2: Strategy blogs and newsletters (14)

Theme key: **G** = general strategy themes · **C** = mostly company-specific analysis · **G/C** = mix of both.

| # | Source | Writes about | 2 recent strategy pieces | Paywall | Theme | Feed |
|---|---|---|---|---|---|---|
| 1 | **Digital Native** (Rex Woodbury) | Consumer tech, AI-era business models | [What Comes After Selling Work?](https://www.digitalnative.tech/p/what-comes-after-selling-work) · [The Interior Design of Software](https://www.digitalnative.tech/p/the-interior-design-of-software) | Free, full text (1.3–3k words) | G | ✅ https://www.digitalnative.tech/feed |
| 2 | **Tanay's Newsletter** (Tanay Jaipuria) | AI business models, agents, commerce | [The Rise of DeployCos](https://www.tanayj.com/p/the-rise-of-deploycos) · [How Personal Agents Get Paid](https://www.tanayj.com/p/how-personal-agents-get-paid) | Mostly free. Some deep dives are paid (e.g. the Anthropic S-1 piece) | G/C | ✅ https://www.tanayj.com/feed |
| 3 | **Clouded Judgement** (Jamin Ball) | Weekly software-market themes + SaaS metrics | [The Value of the Frontier](https://cloudedjudgement.substack.com/p/clouded-judgement-121126-the-value) · [The Agent Cloud](https://cloudedjudgement.substack.com/p/clouded-judgement-11626-the-agent) | Free, full text | G | ✅ https://cloudedjudgement.substack.com/feed |
| 4 | **Investing 101** (Kyle Harrison, Contrary) | Venture, tech and culture essays | [What Software Hasn't Eaten Yet](https://investing101.substack.com/p/what-software-hasnt-eaten-yet) · [Why VCs Love Warren Buffett](https://investing101.substack.com/p/why-vcs-love-warren-buffett) | Free, long (2.5–5k words) | G | ✅ https://investing101.substack.com/feed |
| 5 | **Commoncog** (Cedric Chin) | Business strategy, moats (7 Powers lens), operator expertise | [A Service Advantage is a Counter-Positioning Moat](https://commoncog.com/service-advantage-is-counter-positioning/) · [Tacit Knowledge, Company Brains, and AI](https://commoncog.com/tacit-knowledge-company-brains-ai/) | Partly paid. Some posts are members-only teasers | G | ✅ https://commoncog.com/rss/ |
| 6 | **Strange Loop Canon** (Rohit Krishnan) | AI economics, agents, organizations | [The Business of Building God](https://www.strangeloopcanon.com/p/the-business-of-building-god) · [Agent governance looks like institutional economics](https://www.strangeloopcanon.com/p/agent-governance-looks-less-like) | Free | G | ✅ https://www.strangeloopcanon.com/feed |
| 7 | **Dan Hockenmaier** (danhock.co) | Marketplaces, growth, strategy, PM careers | [Agentic commerce is not for normal people yet](https://www.danhock.co/p/agentic-commerce) · [How scared should Amazon be of agents?](https://www.danhock.co/p/how-scared-should-amazon-be-of-agents) | Mostly free (some teasers) | G | ✅ https://www.danhock.co/feed |
| 8 | **Air Street Press** (Nathan Benaich, State of AI) | AI industry, policy, compute economics | [State of AI: November 2026](https://press.airstreet.com/p/state-of-ai-november-2026) · [The post-training era of biology](https://press.airstreet.com/p/the-post-training-era-of-biology) | Free. Some short link posts | G | ✅ https://press.airstreet.com/feed |
| 9 | **Dror Poleg** | AI, work, and how value shifts in the economy | [The Interface Is the Org Chart](https://newsletter.drorpoleg.com/p/the-interface-is-the-org-chart) · [Survival Is Becoming a Subscription Service](https://newsletter.drorpoleg.com/p/survival-as-a-service) | Free (around 800–1,100 words) | G | ✅ https://www.drorpoleg.com/rss/ |
| 10 | **Construction Physics** (Brian Potter) | How innovation and industries actually work | [The Structure of Technological Search](https://www.construction-physics.com/p/the-structure-of-technological-search) · [Why Did Big Pharma Abandon Antibiotics?](https://www.construction-physics.com/p/why-did-big-pharmaceutical-companies) | Free, very long. Skip the "Reading List" posts | G | ✅ https://www.construction-physics.com/feed |
| 11 | **Big Technology** (Alex Kantrowitz) | Big Tech strategy and news analysis | [The Big Technology Guide To: AI ROI](https://www.bigtechnology.com/p/the-big-technology-guide-to-ai-roi) · [OpenAI: ChatGPT Search Is About 20% of Google's](https://www.bigtechnology.com/p/openai-chatgpt-search-is-about-20) | Mostly free. Some posts paid (e.g. the Anthropic IPO piece) | C | ✅ https://www.bigtechnology.com/feed |
| 12 | **Ethan Ding** | AI and data-infrastructure business models | [why you can't copy palantir](https://ethanding.substack.com/p/why-you-cant-copy-palantir) · [claude code is not making your product better](https://ethanding.substack.com/p/claude-code-is-not-making-your-product) | Free, long. Low cadence (latest 2026-08) | G/C | ✅ https://ethanding.substack.com/feed |
| 13 | **Kwokchain** (Kevin Kwok) | Deep strategy essays (loops, platforms) | [Abstract Warfare: How TSMC Made Its Own Market](https://kwokchain.com/2026/10/09/abstract-warfare-how-tsmc-made-its-own-market/) · [Cursor and SpaceX: In search of a complete loop](https://kwokchain.com/2026/04/23/cursor-and-spacex-in-search-of-a-complete-loop/) | Free, full text. Only about 2 posts a year, but classics | C (general lessons) | ✅ https://kwokchain.com/feed/ |
| 14 | **SaaStr** (Jason Lemkin) | B2B go-to-market, sales, AI agents in go-to-market | [Our AI Agents Closed Our Fiscal Year Books in One Day](https://www.saastr.com/our-ai-agents-closed-our-fiscal-year-books-in-one-day-it-used-to-take-two-months-and-yes-humans-were-still-in-the-loop/) · [It Took Us 1,600 Hours to Build Our AI VP of Revenue](https://www.saastr.com/it-took-us-1600-hours-to-build-our-ai-vp-of-revenue-who-on-your-team-has-1600-hours/) | Free. High volume, and the feed resurfaces old posts (filter by date) | G | ✅ https://www.saastr.com/feed/ |

**Top 5 for "general strategy themes":** Digital Native, Clouded Judgement, Commoncog, Strange Loop Canon, Investing 101.

---

## Notes: rejects and why

**Your suggested blogs that are already followed** (in `publications/`): Stratechery (`stratechery.com/feed` is free, including the weekly articles), Lenny, Not Boring, Benedict Evans, a16z (website + Substack), First Round, Sequoia, Elad Gil, Andrew Chen, Growth Unhinged, The Generalist, Reforge, Casey Winters, Exponential View, Platformer, SemiAnalysis (in ai-product file), Paul Graham, Shreyas Doshi. None of these is re-proposed.

**Blogs rejected:**
- **Matt Levine (Money Stuff):** an RSS feed does exist (`bloomberg.com/opinion/authors/ARbTQlRLRjE/matthew-s-levine.rss`, titles only), but the articles are behind Bloomberg's paywall.
- **The Diff (Byrne Hobart):** the feed is stale (newest item 2022) and the newsletter is mostly paid.
- **Net Interest:** strong fintech writing, but most posts are 500–700-word teasers before the paywall.
- **Hardcore Software (Sinofsky):** recent posts are 30–60-word teasers before the paywall.
- **Leah Tharin:** mostly paywalled, same problem.
- **Newcomer:** partly paywalled, and closer to venture news than strategy.
- **Fintech Business Weekly:** many teaser-length posts.
- **Om Malik:** the blog ended. The last post is "Om Malik, 1966–2026" (2026-06-24).
- **Eugene Wei:** dormant since 2023, though the archive is excellent.
- **John Luttig:** dormant since 2025-07.
- **Sam Altman:** posts rarely.
- **Turner Novak:** his Substack feed is dormant.
- **Rest of World:** the feed has only about 30-word summaries. It's journalism, not strategy.
- **Acquired:** the feed is podcast show notes, not article text.
- **Noahpinion:** mostly macro and politics, so off-topic.
- **Hunter Walk:** short posts aimed at VCs. It's a maybe if you want more volume.
- **No feed found:** Contrary Research, Coatue, Mostly Metrics, Conviction.

**Startups rejected:**
- **Decagon:** no feed, and no ARR disclosed since 2024. Sierra covers the same story.
- **Abridge:** no 2026 revenue disclosure and no feed. OpenEvidence covers health.
- **n8n:** the feed works (`blog.n8n.io/rss/`), but the posts are SEO listicles.

**Couldn't verify:**
- Physical Intelligence's site rate-limited both checks (429).
- Whether the $20B Physical Intelligence round and the Mercor $20B round closed.
- The Stripe–OpenRouter deal.
- OpenEvidence's $15B valuation (secondary sources only).
- Revenue figures marked Sacra are estimates.
- The Gamma and Mercor blogs block scripted requests (403), so I couldn't rule out that a feed exists there.

**Fallback for no-feed companies:** TechCrunch tag feeds (`techcrunch.com/tag/<slug>/feed/`) were confirmed working for Cognition, Harvey, OpenEvidence and Physical Intelligence. The feed items carry no article text, so the pipeline would have to fetch each article. Tag feeds can also include loosely related stories.
