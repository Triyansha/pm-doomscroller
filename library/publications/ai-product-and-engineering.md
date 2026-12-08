# AI product & engineering

AI product and engineering writing a PM can use. It covers how models and agents actually behave, how to evaluate them (evals), what they cost, and how AI-native teams work. Vendor engineering blogs and cookbooks are here as **PM reading**: they show you what is feasible today. Index: [README](README.md).

**How links were checked (2026-12-06):** a plain link returned HTTP 200 to a scripted request. *(from publisher feed)* means the URL came from the publisher's own RSS/Atom feed (the site blocks scripted page loads). *(confirmed by web search)* means a search engine returned the exact URL. **(unverified)** means none of those checks passed. Dates are publication dates from the feed or the page's metadata. `n.d.` means the page shows no date.

## Sources in this file

- [Latent Space (swyx & Alessio)](#latent-space-swyx--alessio)
- [Simon Willison's Weblog](#simon-willisons-weblog)
- [Interconnects (Nathan Lambert)](#interconnects-nathan-lambert)
- [SemiAnalysis](#semianalysis)
- [One Useful Thing (Ethan Mollick)](#one-useful-thing-ethan-mollick)
- [Hamel Husain (evals)](#hamel-husain-evals)
- [Chip Huyen](#chip-huyen)
- [Eugene Yan](#eugene-yan)
- [Anthropic Engineering & Research blog](#anthropic-engineering--research-blog)
- [Claude Cookbooks & Claude Code docs (as PM reading)](#claude-cookbooks--claude-code-docs-as-pm-reading)
- [OpenAI: Cookbook, guides & news](#openai-cookbook-guides--news)
- [Every](#every)
- [Import AI (Jack Clark)](#import-ai-jack-clark)
- [Lil'Log (Lilian Weng)](#lillog-lilian-weng)
- [Andrej Karpathy (bear blog)](#andrej-karpathy-bear-blog)
- [Dwarkesh Podcast](#dwarkesh-podcast)
- [AI as Normal Technology (Narayanan & Kapoor, formerly AI Snake Oil)](#ai-as-normal-technology-narayanan--kapoor-formerly-ai-snake-oil)
- [Jason Liu (jxnl.co)](#jason-liu-jxnlco)
- [Applied LLMs (What We've Learned From A Year of Building with LLMs)](#applied-llms-what-weve-learned-from-a-year-of-building-with-llms)

## Latent Space (swyx & Alessio)

| Field | Value |
|---|---|
| Homepage | https://www.latent.space |
| RSS/Atom feed | https://www.latent.space/feed (redirects to https://latent.space/feed) |
| Paywall | Free (with an optional paid tier) |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` (checked 2026-12-06). |
| Image reuse | Images are the author's/Substack-hosted; use the `og:image` as a credited thumbnail linking back. Do not copy charts into slides without permission. |
| Strongest PM topics | AI engineering, agent products, model and leaderboard ecosystem, AINews daily digest |

**Start here:**

- [The Case for AI Systems Engineering](https://latent.space/p/aisys/) · 2026-12-06
- [Inside Artificial Analysis v5: How the AI Leaderboard Got Rebuilt](https://latent.space/p/inside_artificial_analysis_v5_how_the_ai_leaderboard_got_rebuilt/) · 2026-12-04 *(from publisher feed)*
- [Taste is your moat, with Dylan Field (Figma)](https://latent.space/p/figma/) · 2025-10-02 *(from publisher feed)*
- [The Rise of the AI Engineer (evergreen)](https://latent.space/p/ai-engineer/) · 2023-06-30

## Simon Willison's Weblog

| Field | Value |
|---|---|
| Homepage | https://simonwillison.net |
| RSS/Atom feed | https://simonwillison.net/atom/everything/ (also /atom/entries/ for long posts only) |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Author's own screenshots. Reuse with credit is generally fine; check each post's license. |
| Strongest PM topics | Practical LLM use, prompt injection and agent security, context engineering, tools |

**Start here:**

- [Datasette Agent: an AI assistant for analyzing data in SQLite](https://simonwillison.net/2026/Dec/5/datasette-agent/) · 2026-12-05
- [The lethal trifecta for AI agents: private data, untrusted content, and external communication (evergreen)](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) · 2025-06-16
- [Context engineering](https://simonwillison.net/2025/Jun/27/context-engineering/) · 2025-06-27

## Interconnects (Nathan Lambert)

| Field | Value |
|---|---|
| Homepage | https://www.interconnects.ai |
| RSS/Atom feed | https://www.interconnects.ai/feed |
| Paywall | Partial |
| Embedding | Blocked for third-party iframes: CSP `frame-ancestors 'self' https://*.substack.com` (checked 2026-12-06). Link out, or render our own card. |
| Image reuse | Images are the author's/Substack-hosted; use the `og:image` as a credited thumbnail linking back. Do not copy charts into slides without permission. |
| Strongest PM topics | Post-training, open models, benchmarks and their limits |

**Start here:**

- [How big is the open model economy today?](https://www.interconnects.ai/p/how-well-can-we-measure-open-model) · 2026-11-04
- [Artificial Analysis v5 and the benchmarker's dilemma](https://www.interconnects.ai/p/artificial-analysis-v5-and-the-benchmarkers) · 2026-10-28
- [Open-Source AI & Open Models Reading List](https://www.interconnects.ai/p/open-source-ai-reading-list) · 2026-09-11 *(from publisher feed)*
- [DeepSeek R1's recipe to replicate o1 and the future of reasoning LMs (evergreen)](https://www.interconnects.ai/p/deepseek-r1-recipe-for-o1) · 2025-01-21 *(from publisher feed)*

## SemiAnalysis

| Field | Value |
|---|---|
| Homepage | https://newsletter.semianalysis.com |
| RSS/Atom feed | https://newsletter.semianalysis.com/feed |
| Paywall | Mostly paid. Free sections sit above the paywall. |
| Embedding | Blocked for third-party iframes: CSP `frame-ancestors 'self' https://*.substack.com` (checked 2026-12-06). Link out, or render our own card. |
| Image reuse | Images are the author's/Substack-hosted; use the `og:image` as a credited thumbnail linking back. Do not copy charts into slides without permission. |
| Strongest PM topics | AI compute supply chain, inference economics, model value capture |

**Start here:**

- [Evaluating Recent Model Releases on GDPx](https://newsletter.semianalysis.com/p/evaluating-recent-model-releases) · 2026-11-26
- [The Iron(wood) Throne: Google's TPU Stakes Its Claim on Inference](https://newsletter.semianalysis.com/p/tpu-strikes-the-king) · 2026-11-05
- [AI Value Capture: The Shift To Model Labs](https://newsletter.semianalysis.com/p/ai-value-capture-the-shift-to-model) · 2026-05-01 *(from publisher feed)* · paid
- [Claude Code is the Inflection Point](https://newsletter.semianalysis.com/p/claude-code-is-the-inflection-point) · 2026-02-05 *(from publisher feed)* · paid

## One Useful Thing (Ethan Mollick)

| Field | Value |
|---|---|
| Homepage | https://www.oneusefulthing.org |
| RSS/Atom feed | https://www.oneusefulthing.org/feed |
| Paywall | Free |
| Embedding | Blocked for third-party iframes: CSP `frame-ancestors 'self' https://*.substack.com` (checked 2026-12-06). Link out, or render our own card. |
| Image reuse | Images are the author's/Substack-hosted; use the `og:image` as a credited thumbnail linking back. Do not copy charts into slides without permission. |
| Strongest PM topics | AI adoption in organizations, which AI to use, jagged frontier |

**Start here:**

- [The Organizational AI Gap](https://www.oneusefulthing.org/p/the-organizational-ai-gap) · 2026-11-30
- [An opinionated guide to which AI to use to do stuff](https://www.oneusefulthing.org/p/an-opinionated-guide-to-which-ai-b22) · 2026-07-23
- [Management as AI superpower](https://www.oneusefulthing.org/p/management-as-ai-superpower) · 2026-01-27 *(from publisher feed)*
- [Centaurs and Cyborgs on the Jagged Frontier (evergreen)](https://www.oneusefulthing.org/p/centaurs-and-cyborgs-on-the-jagged) · 2023-09-16

## Hamel Husain (evals)

| Field | Value |
|---|---|
| Homepage | https://hamel.dev |
| RSS/Atom feed | https://hamel.dev/index.xml |
| Paywall | Free blog; the evals course is paid |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI evals, error analysis, LLM-as-judge, AI product improvement loops |

**Start here:**

- [AI Evals: Everything You Need to Know](https://hamel.dev/blog/posts/evals-faq/) · 2026-09-18
- ["It's Hard to Eval" Is a Product Smell](https://hamel.dev/blog/posts/eval-smell/) · 2026-06-29
- [How To Use Decision Models for Evals](https://hamel.dev/blog/posts/decision-model-evals/) · 2026-10-20 *(from publisher feed)*
- [A Field Guide to Rapidly Improving AI Products](https://hamel.dev/blog/posts/field-guide/) · 2025-03-24
- [Your AI Product Needs Evals (evergreen)](https://hamel.dev/blog/posts/evals/) · 2024-03-29

## Chip Huyen

No posts in the last 12 months. Her book *AI Engineering* (O'Reilly, 2025) is the main reference now.

| Field | Value |
|---|---|
| Homepage | https://huyenchip.com |
| RSS/Atom feed | https://huyenchip.com/feed.xml |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI engineering systems, agents, GenAI platform architecture |

**Start here:**

- [Common pitfalls when building generative AI applications](https://huyenchip.com/2025/01/16/ai-engineering-pitfalls.html) · 2025-01-16
- [Agents](https://huyenchip.com/2025/01/07/agents.html) · 2025-01-07
- [Building A Generative AI Platform (evergreen)](https://huyenchip.com/2024/07/25/genai-platform.html) · 2024-07-25

## Eugene Yan

| Field | Value |
|---|---|
| Homepage | https://eugeneyan.com |
| RSS/Atom feed | https://eugeneyan.com/rss/ |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` (checked 2026-12-06). |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Product evals, recsys, LLM system patterns |

**Start here:**

- [Lessons from 12 Evals: Where They Break and What to Measure Instead](https://eugeneyan.com/writing/public-evals) · 2026-11-22
- [How to Work and Compound with AI](https://eugeneyan.com/writing/working-with-ai) · 2026-05-03 *(from publisher feed)*
- [Product Evals in Three Simple Steps](https://eugeneyan.com/writing/product-evals) · 2025-11-23
- [Patterns for Building LLM-based Systems & Products (evergreen)](https://eugeneyan.com/writing/llm-patterns/) · 2023-07-30

## Anthropic Engineering & Research blog

| Field | Value |
|---|---|
| Homepage | https://www.anthropic.com/engineering |
| RSS/Atom feed | None found (`/rss.xml` returns 404) |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` + `frame-ancestors 'self'`. |
| Image reuse | Anthropic copyright. Diagrams may be cited with credit and a link. |
| Strongest PM topics | Agent design patterns, context engineering, tool design, multi-agent systems |

**Start here:**

- [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) · 2025-09-29 · the /engineering/ URL redirects here
- [Writing effective tools for AI agents](https://www.anthropic.com/research/writing-tools-for-agents) · 2025-09-11
- [How we built our multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system) · 2025-06-13
- [Building effective agents (evergreen)](https://www.anthropic.com/research/building-effective-agents) · 2024-12-19

## Claude Cookbooks & Claude Code docs (as PM reading)

| Field | Value |
|---|---|
| Homepage | https://github.com/anthropics/claude-cookbooks |
| RSS/Atom feed | GitHub commits Atom: https://github.com/anthropics/claude-cookbooks/commits/main.atom **(unverified)** |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: deny`, `frame-ancestors 'none'`. |
| Image reuse | Repository license applies (see the repo). |
| Strongest PM topics | What agents can actually do: tool use, RAG, evals, prompts. Read these to calibrate feasibility. |

**Start here:**

- [Claude Cookbooks repository (formerly anthropic-cookbook)](https://github.com/anthropics/claude-cookbooks) · n.d. (living repo)
- [Claude Code best practices](https://code.claude.com/docs/en/best-practices) · n.d. (living doc) · anthropic.com/engineering/claude-code-best-practices redirects here

## OpenAI: Cookbook, guides & news

| Field | Value |
|---|---|
| Homepage | https://developers.openai.com/cookbook (cookbook.openai.com redirects here) |
| RSS/Atom feed | News: https://openai.com/news/rss.xml |
| Paywall | Free |
| Embedding | Blocked: `frame-ancestors 'none'` (checked 2026-12-06). |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Agent-building guides, eval-driven design, demand and pricing signals |

**Start here:**

- [The demand for frontier intelligence](https://openai.com/index/the-demand-for-frontier-intelligence) · 2026-12-02 *(from publisher feed)*
- [How we measure alignment](https://openai.com/index/how-we-measure-alignment) · 2026-12-03 *(from publisher feed)*
- [A Practical Guide to Building AI Agents](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/) · n.d.
- [Eval Driven System Design: From Prototype to Production (cookbook)](https://developers.openai.com/cookbook/examples/partners/eval_driven_system_design/receipt_inspection) · n.d.

## Every

| Field | Value |
|---|---|
| Homepage | https://every.to |
| RSS/Atom feed | None found (`/feed` returns HTML) |
| Paywall | Partial (subscription) |
| Embedding | Restricted: `frame-ancestors 'self' https://editorial.every.to`. Treat as blocked. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI-native work, compound engineering, model 'vibe checks', Claude Code for PMs |

**Start here:**

- [Claude Code for Product Managers](https://every.to/source-code/claude-code-for-product-managers) · 2026-05-01
- [Vibe Check: Fable 5.2 Is a Paradigm Shift, If You Know How to Use It](https://every.to/vibe-check/fable-5-2) · 2026-11-09
- [Compound Engineering Gets an Upgrade](https://every.to/p/compound-engineering-gets-an-upgrade) · 2026-05-29
- [Compound Engineering: How Every Codes With Agents](https://every.to/chain-of-thought/compound-engineering-how-every-codes-with-agents) · 2025-12-11

## Import AI (Jack Clark)

| Field | Value |
|---|---|
| Homepage | https://jack-clark.net |
| RSS/Atom feed | https://jack-clark.net/feed/ |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Weekly AI research digest with policy and safety framing |

**Start here:**

- [Import AI 483: Google's self-healing datacenter; autonomous electrical engineering; AI and the scientific method](https://jack-clark.net/2026/11/30/import-ai-483-googles-self-healing-datacenter-autonomous-electrical-engineering-ai-and-the-scientific-method/) · 2026-11-30 *(from publisher feed)*
- [Import AI 477: In which I tell the IMF the Singularity has begun](https://jack-clark.net/2026/10/19/import-ai-477-in-which-i-tell-the-imf-the-singularity-has-begun/) · 2026-10-19 *(from publisher feed)*

## Lil'Log (Lilian Weng)

| Field | Value |
|---|---|
| Homepage | https://lilianweng.github.io |
| RSS/Atom feed | https://lilianweng.github.io/index.xml |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Technical primers: agents, hallucination, reward hacking |

**Start here:**

- [Harness Engineering for Self-Improvement](https://lilianweng.github.io/posts/2026-07-04-harness/) · 2026-07-04
- [Scaling Laws, Carefully](https://lilianweng.github.io/posts/2026-06-24-scaling-laws/) · 2026-06-24 *(from publisher feed)*
- [LLM Powered Autonomous Agents (evergreen)](https://lilianweng.github.io/posts/2023-06-23-agent/) · 2023-06-23

## Andrej Karpathy (bear blog)

| Field | Value |
|---|---|
| Homepage | https://karpathy.bearblog.dev |
| RSS/Atom feed | https://karpathy.bearblog.dev/feed/ |
| Paywall | Free |
| Embedding | `X-Frame-Options: ALLOWALL`, so embedding is allowed. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Mental models of LLMs, verifiability, yearly AI reviews |

**Start here:**

- [Sequoia Ascent 2026 summary](https://karpathy.bearblog.dev/sequoia-ascent-2026/) · 2026-04-30 *(from publisher feed)*
- [2025 LLM Year in Review](https://karpathy.bearblog.dev/year-in-review-2025/) · 2025-12-19
- [Verifiability](https://karpathy.bearblog.dev/verifiability/) · 2025-11-17

## Dwarkesh Podcast

| Field | Value |
|---|---|
| Homepage | https://www.dwarkesh.com |
| RSS/Atom feed | https://www.dwarkesh.com/feed |
| Paywall | Free |
| Embedding | Blocked for third-party iframes: CSP `frame-ancestors 'self' https://*.substack.com` (checked 2026-12-06). Link out, or render our own card. |
| Image reuse | Images are the author's/Substack-hosted; use the `og:image` as a credited thumbnail linking back. Do not copy charts into slides without permission. |
| Strongest PM topics | Long-form interviews with lab leaders, AI timelines |

**Start here:**

- [Anthropic & OpenAI should release their secret internal models](https://www.dwarkesh.com/p/no-internal-external-gap) · 2026-12-02
- [Dario Amodei: "We are near the end of the exponential"](https://www.dwarkesh.com/p/dario-amodei-2) · 2026-02-13 *(from publisher feed)*
- [Andrej Karpathy: AGI is still a decade away](https://www.dwarkesh.com/p/andrej-karpathy) · 2025-10-17 *(from publisher feed)*

## AI as Normal Technology (Narayanan & Kapoor, formerly AI Snake Oil)

| Field | Value |
|---|---|
| Homepage | https://www.normaltech.ai |
| RSS/Atom feed | https://www.normaltech.ai/feed (aisnakeoil.com/feed redirects here) |
| Paywall | Free |
| Embedding | Blocked for third-party iframes: CSP `frame-ancestors 'self' https://*.substack.com` (checked 2026-12-06). Link out, or render our own card. |
| Image reuse | Images are the author's/Substack-hosted; use the `og:image` as a credited thumbnail linking back. Do not copy charts into slides without permission. |
| Strongest PM topics | Skeptical counterweight: AI agent evaluation, adoption speed, hype checks |

**Start here:**

- [Management consulting is not a thin wrapper on intelligence](https://www.normaltech.ai/p/management-consulting-is-not-a-thin) · 2026-11-23
- [New paper: Emerging trends in AI agent evaluation](https://www.normaltech.ai/p/new-paper-emerging-trends-in-ai-agent) · 2026-10-19 *(from publisher feed)*
- [AI as Normal Technology (evergreen)](https://www.normaltech.ai/p/ai-as-normal-technology) · 2025-04-15

## Jason Liu (jxnl.co)

| Field | Value |
|---|---|
| Homepage | https://jxnl.co |
| RSS/Atom feed | https://jxnl.co/feed_rss_created.xml |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | RAG product improvement, applied AI consulting, taste |

**Start here:**

- [If You Want Taste, You're Gonna Have to Eat](https://jxnl.co/writing/2026/07/05/taste/) · 2026-07-05
- [Codex-maxxing](https://jxnl.co/writing/2026/05/10/codex-maxxing/) · 2026-05-10 *(from publisher feed)*

## Applied LLMs (What We've Learned From A Year of Building with LLMs)

| Field | Value |
|---|---|
| Homepage | https://applied-llms.org |
| RSS/Atom feed | None (single long-form guide) |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Tactical, operational and strategic lessons for LLM products (Yan, Husain, Shankar et al.) |

**Start here:**

- [What We've Learned From A Year of Building with LLMs (evergreen)](https://applied-llms.org/) · 2024 (n.d. on page)

