# Embedding permissions — in-app reader vs external link

Checked: 2026-12-06. Headers were captured with `curl -sIL` using an iPhone Safari user agent. This is not legal advice. It is an engineering policy for a **personal, single-user** app.

## TL;DR

There are three modes, and the app chooses one per source automatically:

| Mode | When | What the user sees |
|---|---|---|
| **A. Iframe** | The page sends **no** `X-Frame-Options` header **and** no CSP `frame-ancestors` (or ours is listed), **and** the content is public (not paywalled) | The original page inside a sheet with the publisher's chrome intact, plus an "Open in browser" control |
| **B. Personal reader view** | Framing is blocked **or** paywalled, **but** the content is public HTML and the site's terms don't forbid automated access | A Readability/Defuddle extraction, rendered **only on the owner's device** with byline, date, canonical link and a prominent "Read on {publisher}" button. Not cached server-side beyond 30 days and never shared. |
| **C. External link** | Paywalled, ToS forbids scraping/automated collection, a bot challenge (403/406), or unknown | Opens a new tab / `SFSafariViewController`-style in-app browser (on a PWA that means `target="_blank"`) |

Our generated **story cards** are a separate thing. They are original commentary: summary, analysis and short quotes with attribution. That stays the same whichever mode the source gets.

---

## 1. How to decide technically

### 1.1 Header check (ingestion time, re-checked every 30 days)

```ts
// returns 'iframe' | 'blocked'
async function frameable(url: string, ourOrigin = 'https://<app>.vercel.app') {
  const res = await fetch(url, { method: 'GET', redirect: 'follow', headers: { 'user-agent': UA } });
  if (!res.ok) return 'blocked';                     // 403/406 = bot wall → treat as blocked
  const xfo = res.headers.get('x-frame-options')?.toUpperCase();
  if (xfo && (xfo.includes('DENY') || xfo.includes('SAMEORIGIN') || xfo.startsWith('ALLOW-FROM'))) return 'blocked';
  const csp = res.headers.get('content-security-policy') ?? '';
  const fa = /frame-ancestors\s+([^;]+)/i.exec(csp)?.[1];
  if (fa) {
    const sources = fa.trim().split(/\s+/);
    if (sources.includes("'none'")) return 'blocked';
    const ok = sources.some(s => s === '*' || s === ourOrigin || (s.startsWith('https://*.') && ourOrigin.endsWith(s.slice(9))));
    if (!ok) return 'blocked';                        // 'self' or other hosts → blocked for us
  }
  return 'iframe';
}
```

Rules:
- **CSP `frame-ancestors` wins over `X-Frame-Options`** in modern browsers ([MDN frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/frame-ancestors), [MDN X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Frame-Options)). `ALLOW-FROM` is obsolete, so treat it as blocked.
- A `<meta http-equiv="Content-Security-Policy">` cannot set `frame-ancestors`. Only the header counts.
- Even when the headers say yes, an iframe **loses the user's login** for paywalled sites: Safari's ITP and Chrome's third-party cookie restrictions block those cookies. **Paywalled sources therefore never get mode A**, even when framing is technically allowed (Stratechery is the example).
- Pages can also frame-bust with JS. Add a client-side fallback: if the iframe hasn't fired `load` within 4 seconds, show the "Open original" button.
- Store the result as `embed_policy` (`iframe | reader | external`) plus `embed_checked_at` on the source registry entry, so the Markdown directory carries it as the brief requires.

### 1.2 Observed headers (2026-12-06)

| Source | HTTP | X-Frame-Options | CSP frame-ancestors | Paywall | → Mode |
|---|---|---|---|---|---|
| **Substack** custom domain (lennysnewsletter.com) | 200 | — | `'self' https://*.substack.com https://substack.com` | Many posts are partially paywalled | **B** for public posts, **C** for paid |
| substack.com | 200 | — | same as above | — | C |
| **Stratechery** (stratechery.com) | 200 | — | — (none) | Daily Updates are paid (Passport) | Free weekly articles: technically A, but **use C** (see §2.2). Never B. |
| **Medium** (medium.com) | **403** (bot challenge) | SAMEORIGIN | — | Member-only posts | **C** |
| Netflix Tech Blog (netflixtechblog.com, Medium-hosted) | **403** | SAMEORIGIN | — | Free | **C** for the page. Use RSS for the summary (`https://netflixtechblog.com/feed` → 200). |
| Uber Engineering (uber.com/blog/engineering) | **406** | SAMEORIGIN | — | Free | C |
| Anthropic news | 200 | SAMEORIGIN | `'self'` | Free | B |
| OpenAI news | 200 | — | `'none'` | Free | B |
| Exa blog | 200 | DENY | `'none'` | Free | B |
| a16z.com | 200 | DENY | `'self'` | Free | B |
| Stripe blog | 200 | SAMEORIGIN | `https://app.contentful.com 'self'` | Free | B |
| Figma blog | 200 | SAMEORIGIN | — | Free | B |
| Notion blog | 200 | — | `'self'` + Notion apps | Free | B |
| Vercel blog | 200 | DENY | `'self'` + Vercel/Contentful/claude.ai hosts | Free | B |
| Linear (linear.app/now) | 200 | — | `'self' https://cms.linear.app` | Free | B |
| Hugging Face blog | 200 | DENY | — | Free | B |
| GitHub blog | 200 | DENY | `'none'` | Free | B |
| Y Combinator blog | 200 | SAMEORIGIN | — | Free | B |
| Every (every.to) | 200 | SAMEORIGIN | — | Mostly paid | C |
| Reforge blog | 200 | `ALLOW-FROM` Reforge hosts | Reforge hosts only | Mixed | B (public posts) |
| Mind the Product | 200 | SAMEORIGIN | builder.io hosts | Free / registration | B |
| Duolingo blog (blog.duolingo.com) | 200 | — | — | Free | **A** |
| Spotify Engineering (engineering.atspotify.com) | 200 | — | — | Free | **A** |
| Airbnb Tech (airbnb.tech) | 200 | — | — | Free | **A** |
| Google Keyword (blog.google) | 200 | — | — | Free | **A** |
| First Round Review | 200 | — | — | Free | **A** |
| Hacker News | 200 | DENY | `'self'` | Free | C (link) |
| Product Hunt | **403** | SAMEORIGIN | — | Free | C |

What this shows: **most company blogs and nearly all AI labs block framing.** Mode A is the exception. The in-app reader experience mostly depends on mode B.

---

## 2. Platform notes

### 2.1 Substack (Lenny's Newsletter and most PM newsletters)

- Frame-ancestors only allows Substack's own hosts, so framing is blocked for us.
- Every publication has an RSS feed at `/feed`, e.g. `https://www.lennysnewsletter.com/feed` → 200. **Prefer the RSS feed** for discovery and the summary. For paywalled posts it contains only the free preview.
- [Substack ToS](https://substack.com/tos), fetched 2026-12-06:
  - Writers own their posts ("you own what you create").
  - Prohibited: anyone who "crawls, scrapes, or spiders any page, data, or portion of Substack", or "copies or stores any significant portion of the content".
  - **Implication:** fetching the RSS feed (which Substack publishes for exactly this use) is fine. Fetching individual public post HTML to build a private reader view is a grey zone under that clause.
- **Policy:** RSS-first.
  - If a post's `content:encoded` holds the full public text, render reader view **from the RSS payload** (mode B, no scraping).
  - If the post is paywalled or truncated, use mode C: show our story card and a "Read on Lenny's Newsletter" link.
- `robots.txt` on lennysnewsletter.com disallows `/embed`, `/feed/private` and private podcast feeds. Never touch the subscriber-private feed URL in ingestion.

### 2.2 Stratechery

- It sends no framing headers, but the [Terms of Service](https://stratechery.com/terms-of-service/) (fetched 2026-12-06) say:
  - "You must not conduct any systematic or automated data collection activities."
  - Personal RSS feeds: "you may not share that feed or use it in any application other than an RSS feed reader."
  - Personal use: "view, download for caching purposes only, and print pages … for your own personal use"; "A subscription is for one person only."
  - Excerpts: "You may reproduce a reasonable excerpt … for a blog post", "not to exceed 40% of content".
  - Sharing: "Weekly Articles" may be forwarded without limit. "Daily Updates" may be forwarded privately at most four times a month.
- The public feed `https://stratechery.com/feed/` → 200 (10 items on 2026-12-06). It carries the free weekly articles in full in `content:encoded`, and it embeds Getty images, so **do not reuse those images**.
- **Policy:**
  - Ingest the **public** feed only, for discovery and summarising.
  - Show the free article via **mode C** (link out). Reasons: Stratechery explicitly limits automated collection, and the owner reads Stratechery like a subscriber.
  - Never ingest the owner's personal Passport feed. Its terms restrict it to RSS-reader use.
  - Story cards may quote short excerpts, far below the 40% ceiling. Keep it to 1–2 sentences per slide, with attribution.

### 2.3 Medium (and Medium-hosted company blogs such as the Netflix Tech Blog)

- Medium returns 403 to scripted requests and sends `X-Frame-Options: SAMEORIGIN`.
- `robots.txt` disallows `GPTBot`, `ClaudeBot`, `GoogleOther`, `Amazonbot`, `Applebot-Extended` and other AI agents from `/`. It also advertises an RSL licence file at `https://medium.com/license.xml`.
- The Medium ToS page (`policy.medium.com/medium-terms-of-service-9db0094a1e0f`) returned 403 to our fetcher, so its wording is **unverified**.
- RSS works: `https://medium.com/feed/<publication>` and custom-domain `/feed` (e.g. `https://netflixtechblog.com/feed` → 200).
- **Policy:** RSS-only ingestion, mode C for reading, and our ingestion agent must not present an AI-crawler UA to Medium.

### 2.4 Company blogs and newsrooms (Anthropic, OpenAI, Exa, Stripe, Figma, Vercel, Uber, etc.)

- Almost all block framing. They are free, public and usually have RSS.
- **Policy:**
  - Mode B (reader view) when the site's robots.txt allows our UA and the page returns 200 to a normal fetch.
  - If it serves a bot wall (Uber's 406, Medium-hosted 403), drop to mode C.
  - Respect `robots.txt` for the article path.
  - Identify the app honestly in the UA (`PMDoomscroller/1.0 (+contact URL)`).
  - Limit fetches to one per article.
- Newsroom images, product screenshots and press kits often carry explicit press-use permission. Record `image_reuse: press-kit | credit-only | no` per source, and only show **annotated screenshots** from sources marked `press-kit` or `credit-only`. Label anything else as a reconstruction, per the brief.

---

## 3. Legal note: reader-mode extraction

**Personal use (this app, one reader).**
- Reader view reformats a page you could load in your browser anyway. Safari Reader and Firefox Reader View (built on Mozilla Readability) do the same thing locally.
- Doing it on our server and keeping a copy is a step further: it is a reproduction, even if private.
- The risk is low when all of the following hold:
  1. Only publicly accessible content.
  2. One user.
  3. Attribution and a canonical link always shown.
  4. No ads or monetisation.
  5. Cached extractions expire (30 days).
  6. Robots.txt and explicit ToS bans on automated collection are respected. That rules out reader view for Substack-scraped HTML, Stratechery and Medium.
- In US terms the relevant doctrine is fair use: purpose, nature, amount and market effect ([US Copyright Office — Fair Use Index](https://www.copyright.gov/fair-use/)). Private, non-commercial, non-substituting reading weighs favourably, but contract terms (ToS) can restrict you independently of copyright.

**Redistribution (sharing, a public app, multi-user).** This is where it changes:
- Serving extracted full text to other people substitutes for the original. That hurts the publisher's market (the fourth fair-use factor) and breaches most ToS.
- In the EU, text-and-data-mining exceptions (Arts. 3–4, [Directive (EU) 2019/790](https://eur-lex.europa.eu/eli/dir/2019/790/oj)) cover *analysis*, not re-publication. Art. 4 also honours machine-readable opt-outs.
- **If the app ever has more than one user, turn mode B off for everyone except owner-authorised sources.** Keep only story cards (original commentary with short quotes), links, and RSS-provided descriptions.

**Our generated stories.**
- They are transformative commentary with short attributed quotes. That is lower risk in both scenarios.
- Never reproduce paywalled text beyond a sentence or two.
- Never reuse source images unless `image_reuse` permits it.
- Always show the publication date and publisher, as the brief requires.

---

## 4. Recommended policy (implement as code)

```
embed_policy(source, article) =
  if source.paywalled(article) or source.tos_forbids_automation  → external
  elif frameable(article.url) == 'iframe' and article.is_public  → iframe
  elif robots_allows(UA, article.url) and fetch(article.url).ok  → reader   (owner-only, 30-day cache)
  else                                                           → external
```

Registry fields per source: `rss_url`, `paywall: none|partial|full`, `embed_policy`, `embed_checked_at`, `tos_url`, `tos_automation: allowed|restricted|unknown`, `image_reuse: press-kit|credit-only|no|unknown`.

Defaults for the named platforms:

| Platform | embed_policy | tos_automation | image_reuse |
|---|---|---|---|
| Substack publications | reader (from RSS `content:encoded` only), else external | restricted (no scraping) | no |
| Stratechery | external | restricted | no (Getty images) |
| Medium / Medium-hosted blogs | external | restricted (AI bots disallowed in robots.txt) | no |
| Company blogs (generic) | reader | unknown → check robots.txt | credit-only unless a press kit exists |
| Blogs with no framing headers (Duolingo, Spotify Eng, Airbnb Tech, blog.google, First Round) | iframe | unknown | credit-only |

UX details:
- Every in-app view has a persistent "Open on {publisher}" button.
- The reader view header shows the publisher logo, author and original date.
- Mode C opens in a new tab and records `opened_external` for "seen" tracking.
