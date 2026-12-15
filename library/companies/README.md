# Company library

There is one Markdown file per company. Each file gives the mission, why the company matters to a PM, dated decisions worth studying, direct primary-source links (engineering blog, newsroom, investor relations, filings) and independent coverage. Every file is checked as of **2026-12-06**, except the 20 fast-growing startups added on **2026-12-12**, which were checked that day: Clay, Cognition, fal, Figure AI, Gamma, Granola, Harvey, Kalshi, Legora, Lovable, Mercor, OpenEvidence, OpenRouter, Physical Intelligence, Ramp, Replit, Sierra, Suno, Supabase and Wispr Flow.

There are **56 companies**: 20 public companies and 36 private companies or subsidiaries. FIS was added on **2026-12-15**. The status, ticker and sector values below come from each file's frontmatter. The logo column shows whether `prototype/public/logos/` holds a mark for the company.

## Other companies and publishers (`entities.json`)

Companies and publishers that stories are about or come from, but that have no full page here (Rivian, Railway, Flapping Airplanes, Slack, Lyft, Sequoia and others), live in `entities.json`: slug, name, kind (`company` or `publisher`), home page, mission with its source URL (verbatim from the organisation's own site; `note` says when it is only the closest self-description), and `aliases` for other slugs stories carry. `npm run build:companies` adds them to the app's company list and to `server/generated/company-slugs.json`, which the pipeline uses so a story about one of them is tagged with it.

## Index

| Company | Status / ticker | Sectors | Logo | Why it matters |
|---|---|---|---|---|
| [Airbnb](airbnb.md) | Public · NASDAQ: ABNB | marketplace, travel, services, ai-apps | Yes (`airbnb.svg`) | Growing beyond homes (hotels, services, experiences) without weakening the core |
| [Alphabet (Google)](alphabet.md) | Public · NASDAQ: GOOGL / GOOG | search, advertising, cloud, ai-models, consumer-ai, video, mobile-platforms | Yes (`google.svg`) | The canonical case of changing search with AI without losing the ads business |
| [Amazon](amazon.md) | Public · NASDAQ: AMZN | e-commerce, marketplace, cloud, subscription, advertising, consumer-ai, devices | Yes (`amazon.svg`) | Prime as the bundle that funds everything |
| [Anthropic](anthropic.md) | Public · NASDAQ: ANT (listed 2026-11-19) | ai-lab, models, api, developer-tools | Yes (`anthropic.svg`) | Same model, two products split by safeguards; frontier models metered apart from subscriptions |
| [Anysphere (Cursor, now Grok Build)](anysphere-cursor.md) | Subsidiary of SpaceX (NASDAQ: SPCX), part of SpaceX Super Intelligence | developer-tools, ai-coding, agents | Yes (`cursor.svg`) | From wrapper to model company to acquired asset in about two years |
| [Apple](apple.md) | Public · NASDAQ: AAPL | consumer-hardware, platforms, app-store, services, consumer-ai | Yes (`apple.svg`) | The hardware-plus-services flywheel |
| [Clay](clay.md) | Private | sales-tech, go-to-market, data-enrichment, agents, saas | **No**, letter mark | Created the "GTM engineer" role; repriced on purpose, knowing it would cost revenue |
| [Cognition (Devin, Windsurf)](cognition.md) | Private | ai-coding, agents, developer-tools, enterprise-ai, models | Yes (`cognition.svg`) | An autonomous agent instead of a copilot; bought Windsurf to add an IDE |
| [Cohere](cohere.md) | Private | ai-lab, models, api, enterprise-ai, sovereign-ai | Yes (`cohere.svg`) | An enterprise-only, sovereign-AI focus as deliberate positioning |
| [Databricks](databricks.md) | Private | data-platform, analytics, ai-infrastructure, enterprise-saas | Yes (`databricks.svg`) | Discloses like a public company while staying private; buys its way to business users |
| [DoorDash](doordash.md) | Public · NASDAQ: DASH | marketplace, delivery, local-commerce, grocery, advertising, autonomy | Yes (`doordash.svg`) | Membership lowers fees per order; growth by acquisition (Wolt, Deliveroo, Instacart) |
| [Duolingo](duolingo.md) | Public · NASDAQ: DUOL | edtech, consumer-subscription, gamification, consumer-ai | Yes (`duolingo.svg`) | Choosing users over revenue, on purpose; gamification at scale |
| [ElevenLabs](elevenlabs.md) | Private | voice-ai, models, api, agents, creative-tools | Yes (`elevenlabs.svg`) | Three businesses on one model stack |
| [Exa](exa.md) | Private | ai-search, api, developer-tools, agents | Yes (`exa.svg`) | The customer is an agent, not a person |
| [fal](fal.md) | Private | ai-infrastructure, inference, generative-media, api, developer-platform | Yes (`fal.svg`) | The inference layer behind other companies' AI image and video features |
| [Figma](figma.md) | Public · NYSE: FIG | design-tools, collaboration, saas, ai-apps | Yes (`figma.svg`) | Moving from seat pricing to seats plus AI credits |
| [FIS](fis.md) | Public · NYSE: FIS | fintech, banking-software, payments, capital-markets, enterprise-software | Yes (`fis.svg`) | Swapped a passive Worldpay stake for an issuer-processing product line; AI agents inside bank compliance |
| [Figure AI](figure-ai.md) | Private | robotics, humanoids, ai-models, hardware, manufacturing | Yes (`figure-ai.svg`) | Hardware hype vs. real deployments; builds its own factory and data app |
| [Gamma](gamma.md) | Private | productivity, ai-apps, presentations, saas | Yes (`gamma.svg`) | Capital-efficient product-led growth: $100M ARR, profitable, about 50 staff |
| [Google DeepMind](google-deepmind.md) | Unit of Alphabet (no separate listing) | ai-lab, models, api, science, consumer-ai | Yes (`deepmind.svg`) | Distribution is the moat |
| [Granola](granola.md) | Private | productivity, ai-apps, meetings, enterprise-ai | Yes (`granola.svg`) | Escaping a commodity feature: from notetaker to company context for agents |
| [Harvey](harvey.md) | Private | legal-ai, vertical-ai, enterprise-ai, agents | Yes (`harvey.png`) | Vertical AI sold to the most conservative buyers |
| [Hugging Face](hugging-face.md) | Private; NVIDIA acquisition pending | ml-platform, open-source, developer-tools, inference, robotics | Yes (`huggingface.svg`) | The neutral-hub business model, now under a hardware owner |
| [Instacart (Maplebear Inc.)](instacart.md) | Public · NASDAQ: CART; DoorDash acquisition pending | marketplace, grocery, delivery, retail-media, enterprise-software | Yes (`instacart.svg`) | Retail media as a second business model |
| [Kalshi](kalshi.md) | Private | fintech, prediction-markets, exchange, sports, derivatives | Yes (`kalshi.svg`) | Sports as the wedge into a regulated exchange; regulation is both moat and main risk |
| [Legora](legora.md) | Private | legal-ai, vertical-ai, enterprise-ai, agents | Yes (`legora.png`) | Harvey's Europe-born rival: a two-player vertical race |
| [Linear](linear.md) | Private | productivity, developer-tools, project-management, agents | Yes (`linear.svg`) | An opinionated method instead of configurability |
| [Lovable](lovable.md) | Private | ai-coding, app-builder, no-code, agents, developer-tools | Yes (`lovable.svg`) | Fastest ARR ramp on record with a tiny team; the user is not an engineer |
| [Mercor](mercor.md) | Private | ai-data, marketplace, evals, future-of-work | **No**, letter mark | A labor marketplace whose buyer is an AI lab; read gross vs. net revenue |
| [Meta Platforms](meta.md) | Public · NASDAQ: META | social, advertising, ai-models, consumer-ai, ar-vr, messaging | Yes (`meta.svg`) | Ads-auction economics funding open models and AI products |
| [Microsoft](microsoft.md) | Public · NASDAQ: MSFT | cloud, productivity-software, ai-platforms, developer-tools, gaming, devices | Yes (`microsoft.svg`) | Copilot as a per-seat AI upsell on an installed base |
| [Mistral AI](mistral-ai.md) | Private | ai-lab, models, api, open-weights, sovereign-ai, compute | Yes (`mistralai.svg`) | Positioning as Europe's open-weights, sovereign lab |
| [Netflix](netflix.md) | Public · NASDAQ: NFLX | streaming, media, subscription, advertising, live-events | Yes (`netflix.svg`) | Engagement drives pricing power; walked away from Warner Bros. |
| [Notion](notion.md) | Private | productivity, collaboration, saas, ai-agents | Yes (`notion.svg`) | Bundle first, meter later |
| [NVIDIA](nvidia.md) | Public · NASDAQ: NVDA | semiconductors, ai-infrastructure, data-center, developer-platform | Yes (`nvidia.svg`) | Selling the full stack, not the chip; owning the ecosystem |
| [OpenAI](openai.md) | Private | ai-lab, models, api, consumer-ai, ads | Yes (`openai.svg`) | The model lineup maps onto pricing tiers; ads for free users |
| [OpenEvidence](openevidence.md) | Private | healthcare-ai, ai-search, advertising, enterprise-ai | Yes (`openevidence.png`) | Free to doctors, paid for by pharma ads: a consumer-style go-to-market in healthcare |
| [OpenRouter](openrouter.md) | Subsidiary of Stripe (private), acquired November 2026 | ai-infrastructure, api, developer-tools, marketplace | Yes (`openrouter.svg`) | A marketplace in the middle of the model market; neutrality under a new owner |
| [Perplexity](perplexity.md) | Private | ai-search, consumer-ai, agents, browser, api | Yes (`perplexity.svg`) | The product moved from answers to actions |
| [Physical Intelligence](physical-intelligence.md) | Private | robotics, ai-lab, models, open-source, api | **No**, letter mark | A pre-revenue research bet: one model for any robot, open weights, then an API |
| [Pinterest](pinterest.md) | Public · NYSE: PINS | social, visual-search, advertising, shopping, consumer-ai | Yes (`pinterest.svg`) | High-intent discovery that has to convert |
| [Ramp](ramp.md) | Private | fintech, corporate-cards, spend-management, ai-agents | Yes (`ramp.svg`) | $2B+ annualized revenue while cash-flow positive; internal AI tools shipped as products |
| [Replit](replit.md) | Private | developer-tools, ai-coding, agents, app-builder, enterprise-ai | Yes (`replit.svg`) | Pivoted from education IDE to agent app builder; compare with Lovable |
| [Robinhood](robinhood.md) | Public · NASDAQ: HOOD | fintech, brokerage, crypto, prediction-markets, subscription | Yes (`robinhood.svg`) | Zero commission, with revenue from elsewhere |
| [Scale AI](scale-ai.md) | Private | ai-data, evals, enterprise-ai, defense, government | Yes (`scale-ai.svg`) | A customer-concentration shock |
| [Shopify](shopify.md) | Public · NASDAQ: SHOP (also TSX) | commerce-platform, saas, payments, agentic-commerce, developer-platform | Yes (`shopify.svg`) | "Arming the rebels": a platform for merchants, now for agents |
| [Sierra](sierra.md) | Private | customer-service, agents, enterprise-ai, voice-ai | Yes (`sierra.svg`) | Outcome-based pricing; agents replacing a whole software category |
| [Snap Inc.](snap.md) | Public · NYSE: SNAP | social, messaging, camera, augmented-reality, advertising, subscription | Yes (`snap.svg`) | Camera-first, friends-first design |
| [Spotify](spotify.md) | Public · NYSE: SPOT | streaming, audio, subscription, advertising, creator-economy | Yes (`spotify.svg`) | The freemium funnel at global scale |
| [Stripe](stripe.md) | Private | fintech, payments, developer-platform, stablecoins, agentic-commerce | Yes (`stripe.svg`) | Its annual letter works like a private company's 10-K |
| [Suno](suno.md) | Private | ai-music, creative-tools, consumer-subscription, consumer-ai | Yes (`suno.svg`) | Consumer AI subscriptions; licensing with some labels while others sue |
| [Supabase](supabase.md) | Private | developer-platform, database, open-source, ai-infrastructure | Yes (`supabase.svg`) | The default backend for AI app builders; open source as distribution |
| [Uber](uber.md) | Public · NYSE: UBER | marketplace, mobility, delivery, autonomy, advertising | Yes (`uber.svg`) | Marketplace balancing with dynamic pricing; autonomy partners |
| [Vercel](vercel.md) | Private | developer-platform, cloud, ai-infrastructure, open-source | Yes (`vercel.svg`) | Open source as the top of the funnel |
| [Wispr Flow](wispr-flow.md) | Private | voice-ai, consumer-ai, productivity, interfaces | Yes (`wispr-flow.svg`) | Voice as the new input interface; competing with free OS dictation |
| [xAI (now SpaceX Super Intelligence)](xai.md) | Subsidiary of SpaceX (NASDAQ: SPCX) | ai-lab, models, api, consumer-ai, compute | Yes (`xai.svg`) | Revenue is mostly compute, not chat |

Logo notes:
- **53 of 56 companies have a mark** (2026-12-15). Marks added that day came from each company's own site or press kit where it offered a usable file, else Simple Icons 16.40.0 or svgl; sources are listed in `research/logos-and-icons.md` §5. A file may be `.svg` or, when the only official asset is a raster, `.png` with alpha. Still a letter mark: Clay (only a 3D raster), Mercor (site blocks fetches) and Physical Intelligence (site rate-limits fetches); a brand-kit file from the owner would fix them.
- **Some frontmatter `logo:` values don't match the file on disk.**
  - `openai.md` says `simple-icons:openai`, but the file came from Lobe Icons.
  - `exa.md`, `cohere.md` and `xai.md` say `none`, yet a file is present.

  The app reads the file on disk, not this field. Correct these fields when a file is next edited.
- **Slugs that map to differently named logo files:**
  - `alphabet` → `google.svg`
  - `google-deepmind` → `deepmind.svg`
  - `anysphere-cursor` → `cursor.svg`
  - `mistral-ai` → `mistralai.svg`
  - `hugging-face` → `huggingface.svg`

  The `ALIAS` map in `tools/build-companies.mjs` handles these.

## 2026 corporate changes recorded in these files

| Change | Date | File(s) |
|---|---|---|
| **SpaceX acquired xAI** in an all-stock deal. xAI now operates as **SpaceX Super Intelligence**: SpaceX Super Intelligence LLC, reported as SpaceX's "Super Intelligence (SI)" segment. x.ai news redirects to spacexsi.com. | 2026-02-02 | [xai.md](xai.md) |
| **SpaceX IPO.** The 424B4 prospectus is dated 2026-06-12, and SpaceX trades on Nasdaq as SPCX. | 2026-06-12 | [xai.md](xai.md), [anysphere-cursor.md](anysphere-cursor.md) |
| **SpaceX acquired Anysphere (Cursor).** The merger agreement was signed 2026-06-16 and closed 2026-08-14. Cursor is now **Grok Build**, part of SpaceX Super Intelligence. | 2026-08-14 | [anysphere-cursor.md](anysphere-cursor.md), [xai.md](xai.md) |
| **Anthropic went public.** It listed on Nasdaq as ANT at $83/share, raising about $93.5B gross plus a ~$26.0B concurrent private placement. | 2026-11-19 | [anthropic.md](anthropic.md) |
| **NVIDIA agreed to acquire Hugging Face** for $12.93B. The deal had **not closed** as of 2026-12-06. Close is expected H1 2027, subject to regulators. | 2026-09-03 | [hugging-face.md](hugging-face.md), [nvidia.md](nvidia.md) |
| **DoorDash agreed to acquire Instacart** for $65/share (~$17B equity value). The deal is **pending**, with close expected end-2027 or H1 2028. | 2026-10-29 | [doordash.md](doordash.md), [instacart.md](instacart.md) |
| **Netflix walked away from Warner Bros.** It agreed the deal 2025-12-05, then terminated it rather than match Paramount Skydance's bid. | 2026-02-26/27 | [netflix.md](netflix.md) |
| **Cohere agreed to acquire Aleph Alpha.** The deal is **pending** regulatory approval. Cohere also acquired Reliant AI on 2026-05-19. | 2026-09-16 | [cohere.md](cohere.md) |
| **Databricks raised $5B at a $190B valuation** and is still private. It also acquired Panther (agreed 2026-06-16) and Row Zero (2026-09-24). | 2026-08-13 | [databricks.md](databricks.md) |
| **Vercel acquired Better Auth.** | 2026-07-07 | [vercel.md](vercel.md) |
| **Stripe acquired OpenRouter.** Announced 2026-08-19, terms not disclosed (press reported $7B+). Stripe's blog says the deal completed in November 2026. OpenRouter says it keeps the same name, product and roadmap. | 2026-08-19 / 2026-11 | [openrouter.md](openrouter.md) |
| **Supabase agreed to acquire Turso** (SQLite). Terms not disclosed; close not confirmed. | 2026-10-02 | [supabase.md](supabase.md) |
| **Mercor agreed to acquire Deeptune** (reinforcement-learning environments). | 2026-07-09 | [mercor.md](mercor.md) |
| **Replit acquired Atta** (business analysis and charting). | 2026-09-25 | [replit.md](replit.md) |
| **Notion named its first board.** It is still private, with no S-1. | 2026-06-08 | [notion.md](notion.md) |

Still private with IPO talk but no filing: Cohere, ElevenLabs, Mistral AI, Notion, Perplexity, Vercel, Databricks.

**Naming rule.** Call SpaceX's AI division **SpaceX Super Intelligence**, as its official site spacexsi.com does. The press also writes "SpaceXAI" and "SpaceXSI". Keep those spellings only inside verbatim quotes: `anysphere-cursor.md` quotes Cursor's homepage, which says "SpaceXAI". Everywhere else, `anysphere-cursor.md` was updated on 2026-12-06 to use "SpaceX Super Intelligence".

## How to add a company

1. **Create `library/companies/<slug>.md`.** The slug is lowercase kebab-case. It becomes the company id used in `Story.subjects` and `Story.mentions`.
2. **Frontmatter.** Copy it from an existing file such as `uber.md`:
   ```yaml
   ---
   slug: <slug>
   name: <Display Name>
   status: public | private
   parent: <only for subsidiaries or pending acquisitions; say what and when>
   ticker: <EXCHANGE: TICKER, or empty>
   domain: <primary domain>
   logo: <simple-icons:slug | lobe:name | svgl:file | none>  # note where the mark came from
   sectors: [<sector>, <sector>]
   ---
   ```
3. **Body.** Use these sections in this order. The company menu parser depends on them.
   - `# <Name>`
   - `**Mission:** "<quoted mission>" ([source](<url>))`: the quote and link become the mission line on the company sheet.
   - An optional `**Current status (as of YYYY-MM-DD):**` paragraph for listings, acquisitions or pending deals.
   - `## Why it matters to a PM`: 3–5 bullets. Each starts with a **bold claim**, then evidence with a link. Label our reading as "Interpretation:".
   - `## Decisions worth studying (last ~24 months)`: dated bullets, `- **YYYY-MM-DD: <decision>.** … ([source](<url>))`.
   - `## Primary sources`: a table with columns `| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |`. The first 8 rows become the links on the company sheet, so put the engineering blog, newsroom, investor relations and latest filings first.
   - `## Independent coverage to watch`: links with dates and paywall notes. User submissions about the company are appended here by the ingestion write-back.
4. **Links must be real.** Never invent a URL. Mark anything you couldn't open as `(unverified)`.
5. **Logo.** Save the mark as `prototype/public/logos/<file>.svg`, in this order: Simple Icons (pinned 16.x), then Lobe Icons, then svgl. Never store Brandfetch or logo.dev images. If the file name differs from the slug, add the slug to `ALIAS` in `tools/build-companies.mjs`. With no file, the app shows a letter mark.
6. **Regenerate the app's company menu:**
   ```bash
   node tools/build-companies.mjs
   ```
   This rewrites `prototype/src/data/companies.generated.ts` and prints any companies without a logo. Don't edit the generated file by hand.
7. **Add a row** to the index table above, and to the 2026 changes table if the file records a listing, acquisition or pending deal.
