---
slug: supabase
name: Supabase
status: private
ticker:
domain: supabase.com
logo: simple-icons:supabase
sectors: [developer-platform, database, open-source, ai-infrastructure]
---
# Supabase

**Mission:** "We're on a mission to build the best developer platform" ([source](https://supabase.com/careers))

The homepage adds: "Supabase is built in the open because we believe great developer tools should be transparent, inspectable, and owned by the community." ([homepage](https://supabase.com/))

## Why it matters to a PM
- **The backend that AI app builders default to.** Supabase says "more than 60% of new databases are launched by some sort of AI tool" and that database launches grew 600% in a year (2026-06). Lovable Cloud runs every project on Supabase, and Bolt, v0 and Figma Make are named users of its white-label offering. Interpretation: the customer who picks the database is increasingly another product's agent, not a developer reading docs. ([Series F](https://supabase.com/blog/supabase-series-f), [Lovable Cloud](https://supabase.com/blog/lovable-cloud-launch), [Supabase for Platforms](https://supabase.com/blog/introducing-supabase-for-platforms))
- **A product line built for platforms that resell it.** Supabase for Platforms (2025-12) lets a platform provision backends "on behalf of their users", with scale-to-zero Nano compute billed by compute hour and a flow where end users can later claim the project into their own Supabase org. This is a B2B2C go-to-market where the partner owns the end user at first. ([source](https://supabase.com/blog/introducing-supabase-for-platforms))
- **Designing for agents as users.** An official MCP server (2025-04), a remote MCP server (2025-10), scoped and enterprise-managed auth for MCP (2026), and "a local Supabase project per agent" (2026-10). The Turso acquisition (2026-10) is explained by agents creating databases at a scale current infrastructure can't handle. ([MCP server](https://supabase.com/blog/mcp-server), [Turso](https://supabase.com/blog/supabase-is-acquiring-turso), [per-agent projects](https://supabase.com/blog/local-supabase-project-per-agent-with-or-without-docker))
- **Open source and community as distribution.** Supabase reports 10M+ registered developers and 100k+ GitHub stars, runs recurring Launch Weeks, released its OrioleDB patent to the Postgres community, and offered early customers and contributors a $1M "community round" alongside its Series E. ([company page](https://supabase.com/company), [OrioleDB patent](https://supabase.com/blog/orioledb-patent-free), [Series E](https://supabase.com/blog/supabase-series-e))
- **Valuation ran ahead of disclosed revenue.** Valuations went $2B (2025-04) → $5B (2025-10) → $10B pre-money (2026-06), and Supabase doesn't publish revenue. Sacra estimates $251M annualized revenue at the end of October 2026 (estimate, not company-reported). Interpretation: usage numbers (developers, databases) are doing the work that revenue numbers do for public companies. ([Series F](https://supabase.com/blog/supabase-series-f), [Sacra](https://sacra.com/c/supabase/))

## Decisions worth studying (last ~24 months)
- **2025-04-04: Official Supabase MCP server,** connecting AI coding tools such as Cursor and Claude directly to a project. ([source](https://supabase.com/blog/mcp-server))
- **2025-04-22: $200M Series D at a reported $2B, led by Accel.** The valuation is from press (Fortune, TechCrunch); TechCrunch reports 2M+ developers at the time. (secondary) ([source](https://techcrunch.com/2025/04/22/vibe-coding-helps-supabase-nab-200m-at-2b-valuation-just-seven-months-after-its-last-raise/))
- **2025-06-10: Announced Multigres, "Vitess for Postgres",** a horizontal-scaling layer; v0.1 alpha followed 2026-06-04 and a private alpha with automatic failover 2026-10-29. ([source](https://supabase.com/blog/multigres-vitess-for-postgres), [private alpha](https://supabase.com/blog/multigres-private-alpha))
- **2025-09-29: Became the backend for Lovable Cloud.** Supabase said 40,000+ new databases were launching per day. ([source](https://supabase.com/blog/lovable-cloud-launch))
- **2025-10-03: $100M Series E at $5B pre-money, led by Accel and Peak XV,** with a $1M community round and a standing policy that employees may sell 25% of vested stock each round. ([source](https://supabase.com/blog/supabase-series-e))
- **2025-12-05: Launched Supabase for Platforms,** a white-label backend for AI builders and other platforms. ([source](https://supabase.com/blog/introducing-supabase-for-platforms))
- **2026-04-14: Handed the Stripe Sync Engine it built over to Stripe** to maintain. ([source](https://supabase.com/blog/stripe-sync-engine-transfer))
- **2026-06-04: $500M Series F at $10B pre-money, led by GIC,** with Georgian and Salesforce Ventures new and Stripe investing again. Supabase reported "nearly 10 million developers"; stated uses include open source work, reliability and support, and employee liquidity. ([source](https://supabase.com/blog/supabase-series-f))
- **2026-10-02: Agreed to acquire Turso,** the SQLite company, to build infrastructure for agent-created databases. Terms weren't disclosed, and the post doesn't say whether the deal had closed. ([source](https://supabase.com/blog/supabase-is-acquiring-turso))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (engineering, product, company) | https://supabase.com/blog | https://supabase.com/rss.xml | free; iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self'); company-owned images, brand assets at https://supabase.com/brand-assets |
| Changelog | https://supabase.com/changelog | https://supabase.com/changelog/rss.xml | free; iframe blocked (same headers as the blog) |
| Funding announcements | https://supabase.com/blog/supabase-series-f | via rss.xml | free; Series E: https://supabase.com/blog/supabase-series-e |
| Docs | https://supabase.com/docs | none found | free; iframe blocked |
| Pricing | https://supabase.com/pricing | n/a | free; iframe blocked |
| Company / metrics page | https://supabase.com/company | n/a | free; developer count, GitHub stars, investor list |
| Acquisitions | https://supabase.com/blog/supabase-is-acquiring-turso | via rss.xml | free; earlier: [Oriole](https://supabase.com/blog/supabase-acquires-oriole), [Triplit](https://supabase.com/blog/triplit-joins-supabase), [BKND](https://supabase.com/blog/bknd-joins-supabase), [Hydra](https://supabase.com/blog/hydra-joins-supabase) |
| Platform partners offering | https://supabase.com/blog/introducing-supabase-for-platforms | via rss.xml | free |
| Source code | https://github.com/supabase/supabase | n/a | open source; main monorepo |
| Brand assets | https://supabase.com/brand-assets | n/a | official logos and usage rules |

## Independent coverage to watch
- TechCrunch on the Series D (2025-04-22): https://techcrunch.com/2025/04/22/vibe-coding-helps-supabase-nab-200m-at-2b-valuation-just-seven-months-after-its-last-raise/
- TechCrunch on the Series E (2025-10-03): https://techcrunch.com/2025/10/03/supabase-nabs-5b-valuation-four-months-after-hitting-2b/
- TechCrunch on the Series F (2026-06-05): https://techcrunch.com/2026/06/05/supabase-doubles-valuation-to-10b-in-8-months/
- Sacra, "Vibe coding's backend" and company page with revenue estimates (partly paywalled): https://sacra.com/research/vibe-codings-backend, https://sacra.com/c/supabase/
