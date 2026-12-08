---
slug: figma
name: Figma
status: public
ticker: NYSE: FIG
domain: figma.com
logo: simple-icons:figma
sectors: [design-tools, collaboration, saas, ai-apps]
---
# Figma
**Mission:** "Our vision is to make design accessible to all because we know that nothing great is made alone." ([source](https://www.figma.com/careers/))
<!-- Figma calls this its "vision", not its "mission". The 10-K Business section opens: "Figma is where teams come together to turn ideas into the world's best digital products and experiences." -->

## Why it matters to a PM
- **Moving from seat pricing to seats plus AI credits.** Each seat type comes with a set number of AI credits. Since 2026-03-18 Figma enforces those limits, and teams can buy more through a credits subscription or pay-as-you-go ([blog](https://www.figma.com/blog/updates-to-ai-credits-in-figma/)). Good case for pricing usage-based AI on top of an existing seat business. Forum users pushed back hard on the change.
- **Spending gross margin to drive AI adoption.** Q3 2026 non-GAAP gross margin was 82%. Over the same period Figma doubled the share of work handled by its own post-trained design model and moved more onto open-weight models ([Q3 2026 release, SEC](https://www.sec.gov/Archives/edgar/data/1579878/000162828026070133/q326pressrelease.htm)). Interpretation: Figma is trading margin now for usage, and plans to win the margin back by owning its models.
- **Growing from the design canvas into code.** Figma Make (prompt to app), Code Layers (working code on the canvas, open beta 2026-10-14) and the MCP server (its fastest-growing product in Q3 2026) push Figma into territory that belongs to coding agents. CEO framing: "As code becomes a commodity, value is moving up the stack to design."
- **Expansion metrics a public company reports.** Net dollar retention was 131%, with 16,566 customers above $10k ARR and 1,717 above $100k ARR (as of 2026-09-30). These are useful benchmarks for land-and-expand.
- **Using acquisitions to add new media types.** Weavy became Figma Weave (image, video and motion, with the user choosing the model). Figma did not try to build a generative media stack itself.

## Decisions worth studying (last ~24 months)
- **2025-05-07: Launched Figma Make**, a prompt-to-app tool, at Config. This was Figma's answer to vibe-coding tools ([Figma blog](https://www.figma.com/blog/introducing-figma-make/)).
- **2025-07-30: Priced its IPO** at $33/share, and FIG began trading on the NYSE on 2025-07-31. About two-thirds of the shares came from selling stockholders ([Figma blog](https://www.figma.com/blog/ipo-pricing/)).
- **2025-10-30: Acquired Weavy** and relaunched it as Figma Weave, a node-based AI media canvas that works with many models ([Figma blog](https://www.figma.com/blog/welcome-weavy-to-figma/)).
- **2025-12-09: Announced metered AI credits** (enforced from 2026-03-18), with a credits subscription and pay-as-you-go add-ons ([Figma blog](https://www.figma.com/blog/updates-to-ai-credits-in-figma/)). This is the main pricing case: before, AI was effectively bundled into seats; now it is metered per seat.
- **2026-10-06: Made the Figma agent generally available** ([release notes](https://www.figma.com/release-notes/?title=the-figma-agent-is-generally-available)). In Q3, Figma chose to pay the inference cost before GA. By 2026-10-31, 65% of customers above $10k ARR used the agent weekly ([Q3 2026 release, SEC](https://www.sec.gov/Archives/edgar/data/1579878/000162828026070133/q326pressrelease.htm)).
- **2026-10-15: "Build by design"** (Config India). Figma shipped Code Layers and code-backed workflows that take designs to production ([Figma blog](https://www.figma.com/blog/build-by-design/)). Engineering background on Figma's own model: [Training a Figma-fluent editing model](https://www.figma.com/blog/training-a-figma-fluent-editing-model/) (2026-10-29).

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product + company news) | https://www.figma.com/blog/ | https://www.figma.com/blog/feed/atom.xml | Free. iframe blocked (XFO SAMEORIGIN). Company-owned images; reuse requires following the brand rules at https://www.figma.com/using-the-figma-brand/ |
| Engineering blog | https://www.figma.com/blog/engineering/ | Not found separately (covered by the main blog Atom feed) | Free. iframe blocked (XFO SAMEORIGIN). Example: https://www.figma.com/blog/how-we-secure-figmas-multiplayer-agent-platform/ |
| Newsroom | https://www.figma.com/newsroom/ | Not found (use the blog feed) | Free. iframe blocked (XFO SAMEORIGIN). /press/ returns 404 |
| Release notes / changelog | https://www.figma.com/release-notes/ | https://www.figma.com/release-notes/feed/atom.xml | Free. iframe blocked (XFO SAMEORIGIN). Daily cadence, good for ingestion |
| Developer docs (REST API) | https://developers.figma.com/docs/rest-api/ | Not found | Free. iframe blocked (XFO SAMEORIGIN) |
| Pricing | https://www.figma.com/pricing/ | n/a | Free. iframe blocked (XFO SAMEORIGIN) |
| Investor relations | https://investor.figma.com (verified via search; returns 403 to curl) | Not found | Free. iframe blocked (XFO SAMEORIGIN) |
| Shareholder letter / prepared remarks, Q3 2026 | https://s206.q4cdn.com/973901332/files/content_files/Figma-Q3-2026-Prepared-Remarks.pdf | n/a | Free PDF on the Q4 CDN. No XFO/CSP seen, so embedding is likely OK |
| Prepared remarks, Q1 2026 | https://s206.q4cdn.com/973901332/files/doc_financials/2026/q1/Figma-Q1-2026-Prepared-Remarks.pdf | n/a | Free PDF |
| Earnings release, Q3 2026 (8-K Ex. 99.1) | https://www.sec.gov/Archives/edgar/data/1579878/000162828026070133/q326pressrelease.htm | n/a | Free. sec.gov needs a declared User-Agent. iframe blocked (XFO SAMEORIGIN) |
| 10-Q, Q3 2026 | https://www.sec.gov/Archives/edgar/data/1579878/000162828026070272/fig-20260930.htm | n/a | Free. sec.gov XFO SAMEORIGIN |
| 10-K, FY2025 (filed 2026-02-18) | https://www.sec.gov/Archives/edgar/data/1579878/000162828026009228/fig-20251231.htm | n/a | Free. sec.gov XFO SAMEORIGIN |
| S-1 (IPO prospectus, 2025) | https://www.sec.gov/Archives/edgar/data/1579878/000162828025033742/figma-sx1.htm | n/a | Free. Explains the pre-IPO business model in depth |
| All SEC filings (EDGAR, CIK 1579878) | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=1579878&type=10-K | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=1579878&type=&dateb=&owner=include&count=40&output=atom | Free. Atom feed needs a declared UA |

## Independent coverage to watch
- Stratechery, [An Interview with Figma CEO Dylan Field About Design and AI](https://stratechery.com/2026/an-interview-with-figma-ceo-dylan-field-about-design-and-ai/) (2026). Interview is for subscribers (paywalled). No XFO seen.
- Sacra, [Figma company page](https://sacra.com/c/figma/). Revenue and valuation estimates; partly paywalled. XFO SAMEORIGIN.
