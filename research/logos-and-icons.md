# Logos and icons — research notes

Checked: 2026-12-06. Versions are from the npm registry on that date; every CDN URL below was requested and returned HTTP 200 unless marked otherwise.

## TL;DR

- **Company logos:** ship them as **local static SVGs** in `prototype/public/logos/<slug>.svg`. The primary source is **Simple Icons** (`simple-icons@16.40.0`, CC0, 3,477 monochrome brand marks, 24×24, recolourable). For AI labs it lacks, use **Lobe Icons** (`@lobehub/icons-static-svg@1.107.0`, MIT, about 1,000 AI/LLM marks). For a few big brands that are missing from both, use **svgl** (`api.svgl.app`). For the long tail of companies you ingest later, a **logo.dev** or **Brandfetch** runtime URL can be the fallback, with a lettermark as the last resort.
- **UI icons:** **Phosphor** (`@phosphor-icons/react@2.1.10`, MIT, 1,512 icons × 6 weights). Use the **Light** weight for quiet controls and **Fill** for active states, such as a saved bookmark.
- **Clearbit's free Logo API is dead.** `logo.clearbit.com` stopped working on 8 Dec 2025, and it timed out from here when tested on 2026-12-06. Don't use it.

---

## 1. Company logo corpus

### 1.1 Simple Icons (primary)

| Item | Value |
|---|---|
| Repo | https://github.com/simple-icons/simple-icons |
| License | **CC0-1.0** for the SVG data. The marks themselves remain the owners' trademarks (see §1.7). |
| Count | **3,477** icons in `simple-icons@16.40.0` (counted from `data/simple-icons.json`) |
| Format | One path, `viewBox="0 0 24 24"`, `role="img"` with `<title>`, and no fill. Set it with CSS (`fill: currentColor`) or with the brand `hex` in the JSON. |
| npm | `simple-icons@16.40.0` (`import { siNetflix } from 'simple-icons'` gives `.svg`, `.path`, `.hex` and `.title`), or `@icons-pack/react-simple-icons` for React components |
| CDN | `https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/<slug>.svg` |
| Data | `https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/data/simple-icons.json` (title, hex, guidelines URL per brand) |
| Removal policy | Brands can ask for removal, and removals usually ship in the twice-yearly major releases ([DISCLAIMER.md](https://github.com/simple-icons/simple-icons/blob/develop/DISCLAIMER.md)). **Pin the major version** so a logo doesn't disappear on upgrade. |

**Coverage of the requested companies** (checked by fetching each SVG from the pinned CDN):

| Company | In Simple Icons 16.40.0? | Slug | Brand hex | Brand guidelines URL in data |
|---|---|---|---|---|
| Uber | Yes | `uber` | #000000 | assets.uber.com user guide |
| Netflix | Yes | `netflix` | #E50914 | brand.netflix.com |
| Anthropic | Yes | `anthropic` | #191919 | — (also `claude` exists) |
| OpenAI | **No** (only `openaigym`) | — | — | — |
| Exa | **No** | — | — | — |
| Airbnb | Yes | `airbnb` | #FF5A5F | — |
| Spotify | Yes | `spotify` | #1ED760 | developer.spotify.com |
| Stripe | Yes | `stripe` | #635BFF | — |
| Figma | Yes | `figma` | #F24E1E | figma.com/using-the-figma-brand |
| Notion | Yes | `notion` | #000000 | — |
| Linear | Yes | `linear` | #5E6AD2 | — |
| Vercel | Yes | `vercel` | #000000 | vercel.com/geist/brands |
| Perplexity | Yes | `perplexity` | #1FB8CD | — |
| Cursor | Yes | `cursor` | #000000 | — |
| Mistral | Yes | `mistralai` | #FA520F | — |
| Hugging Face | Yes | `huggingface` | #FFD21E | huggingface.co/brand |
| NVIDIA | Yes | `nvidia` | #76B900 | — |
| Duolingo | Yes | `duolingo` | #58CC02 | design.duolingo.com |
| Meta | Yes | `meta` | #0467DF | facebook.com/brand/resources |
| Google | Yes | `google` | #4285F4 | about.google brand resource center |
| Microsoft | **No** (no `Microsoft*` titles at all) | — | — | — |
| Apple | Yes | `apple` | #000000 | — |
| Amazon | **No** (no `Amazon*` titles at all) | — | — | — |

Result: Simple Icons has 19 of 23. OpenAI, Exa, Microsoft and Amazon are missing. Related marks it does have, which help with AI-lab cards: `claude`, `googlegemini`, `metaai`.

### 1.2 svgl (secondary, especially for AI and big tech)

| Item | Value |
|---|---|
| Site / repo | https://svgl.app · https://github.com/pheralb/svgl |
| Count | 686 entries in `GET https://api.svgl.app` (2026-12-06). The "AI" category has 80. |
| API | `GET https://api.svgl.app?search=<q>` · `/category/<name>` · `/categories` · `https://api.svgl.app/svg/<file>.svg` (optimised) · `?framework=react` returns a component. No auth. Rate-limited, with no number published, and the docs say to cache responses. |
| Terms | The API is "intended to be used for extensions, plugins, or other tools", and you must not "create the same product as SVGL" ([svgl.app/api](https://svgl.app/api)). The page says nothing about trademarks, so the trademark rules in §1.7 still apply. |
| Light/dark | Many entries have `route.light` / `route.dark` and separate wordmarks. OpenAI, for example, has `openai.svg`, `openai_dark.svg` and both wordmarks. |
| AI coverage (sample) | OpenAI, Anthropic, Claude AI, Claude Code, Codex, Cohere, DeepSeek, Gemini, Grok, xAI, Groq, Hugging Face, Hume AI, Inflection AI, Kimi, Lovable, Manus, Midjourney, Mistral AI, Model Context Protocol, NVIDIA, Ollama, OpenRouter, Perplexity AI, Qwen, Replicate, Replit, Runway, Stability AI, Suno, Together AI, Windsurf, Firecrawl, Devin, Granola |
| **Not in svgl** | Exa (`?search=exa` returns "SVG not found") and plain Amazon (only Amazon Q and AWS) |
| Has | `microsoft.svg` (the official four-colour squares) |

### 1.3 Lobe Icons (AI company marks)

| Item | Value |
|---|---|
| Repo | https://github.com/lobehub/lobe-icons |
| License | MIT (npm metadata) |
| Packages | `@lobehub/icons@6.21.0` (React components with Mono/Color/Text/Combine variants), `@lobehub/icons-static-svg@1.107.0` (plain SVGs, **1,001 files**) |
| CDN | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/<name>.svg` and `<name>-color.svg` |
| Format | 24×24, `fill="currentColor"`, includes `<title>`, so it matches Simple Icons visually |
| Coverage checked | `exa` ✓ (plus `exa-color` in #1F40ED), `openai` ✓, `anthropic` ✓, `claude` ✓, `aws` ✓, `bedrock` ✓, `nova` ✓; `microsoft` ✓ but its title is "Azure"; `amazon` ✗ |
| Best for | Exa and every model/lab/tool in the AI frontier set (DeepSeek, Qwen, Moonshot, etc.). It is the richest AI-specific set. |

### 1.4 Brandfetch Logo API (runtime fallback for the long tail)

Source: https://docs.brandfetch.com/logo-api/overview (checked 2026-12-06).

- URL: `https://cdn.brandfetch.io/domain/<domain>/icon/theme/dark/fallback/lettermark?c=<CLIENT_ID>`. It also accepts `ticker/` and `isin/`. The logo type can be `icon`, `symbol` or `logo`, and SVG is available for `logo`/`symbol`.
- **Free tier: 1,000,000 requests/month with no attribution required.** These are soft limits. Throughput is capped at 1,000 requests per 5 minutes per IP and 2,400 per 5 minutes per customer.
- Terms that matter here:
  - It is hotlink-only. A `Referer` header is required.
  - Programmatic downloading is not allowed.
  - **Storing logos needs the Enterprise self-hosted option.**
  - An app whose only content is the logos is not allowed.

  So Brandfetch works for an `<img>` in the browser, but you may **not** download its logos into `public/logos/`.
- The built-in `fallback/lettermark` is useful for unknown companies that come in through paste-a-URL.

### 1.5 logo.dev (Clearbit's successor)

Sources: https://www.logo.dev/pricing, https://www.logo.dev/clearbit (checked 2026-12-06).

| Plan | Price | Logo CDN requests/mo | Attribution |
|---|---|---|---|
| Community | $0 | 500,000 | Required **only for commercial projects** ("Logos provided by Logo.dev") |
| Startup | $50/mo ($400/yr) | 1,000,000 | No |
| Pro | $180/mo ($1,800/yr) | 5,000,000 | No |

- URL form: `https://img.logo.dev/<domain>?token=<publishable_key>`. Without a token it returns **401** (tested).
- This personal, non-commercial app would fall under Community with no attribution required. Even so, a small "Logos by Logo.dev" credit in Settings is cheap insurance.

### 1.6 Clearbit — status: shut down

- HubSpot, which owns Clearbit, first announced that the free Logo API would sunset on 1 Dec 2025 ([HubSpot community](https://community.hubspot.com/t/clearbit-logo-api-will-be-sunset-on-december-1-2025/134244), [Clearbit changelog 2025-06-10](https://clearbit.com/changelog/2025-06-10)). The final date was **8 Dec 2025** ([Clearbit changelog 2025-11-24](https://clearbit.com/changelog/2025-11-24)).
- `curl https://logo.clearbit.com/stripe.com` returned no response (timeout/000) on 2026-12-06.
- Clearbit points users to logo.dev; Brandfetch also has a migration guide at https://docs.brandfetch.com/guides/migrate-from-clearbit-logo-api.

### 1.7 Trademark / usage note

- The licence on an icon *file* (CC0, MIT) covers only the SVG drawing. **The mark is still the owner's trademark.** Simple Icons says so explicitly and asks users to obtain the permissions they need ([DISCLAIMER.md](https://github.com/simple-icons/simple-icons/blob/develop/DISCLAIMER.md)).
- This app uses logos **nominatively**: to identify the company a story is about, or a publisher. That is the generally accepted use. Rules to follow:
  1. Never imply endorsement. No "Netflix × PM Doomscroller" lockups, and no logo as the app icon.
  2. Don't alter the mark. Recolouring a mono mark to the UI ink colour is normal practice and what Simple Icons is designed for. Don't distort it, add effects, or combine it with other marks.
  3. Always give the mark an accessible name: `<img alt="Netflix">` or `<svg role="img" aria-label="Netflix">`.
  4. Keep the logo smaller and less prominent than the app's own content.
  5. Keep the `guidelines` URL from simple-icons.json in the company registry, so a brand's own rules are one click away.
  6. If a brand objects, remove its mark and fall back to a lettermark.
- The app is personal and non-commercial, which lowers the risk further. Redistributing it (an app store, a public site) is when to check the rules again.

### 1.8 Recommended logo pipeline

1. **Build time:** for each company in `library/companies/`, resolve its mark in this order:
   1. `simple-icons` slug (pinned 16.x)
   2. `@lobehub/icons-static-svg` (pinned 1.107.x)
   3. svgl (`api.svgl.app/svg/<file>.svg`)
   4. A generated **lettermark SVG**: the first letter on a neutral rounded square, with `<title>` set to the company name

   Write the result to `public/logos/<slug>.svg` and store `{slug, title, hex, source, license, guidelinesUrl}` in a `logos.json` manifest.
2. **Runtime, long tail:** for a company that comes in through paste-a-URL and isn't in the manifest yet, render the Brandfetch or logo.dev `<img>` URL by domain, hotlinked and never stored. Fall back to the lettermark `onError`.
3. Render mono marks with `fill: currentColor` so they follow light/dark themes. Use `hex` only for small accent dots on company filter chips.

---

## 2. Logo files saved to `prototype/public/logos/`

All 22 were saved on 2026-12-06.

| File | Source | Licence of file |
|---|---|---|
| uber.svg, netflix.svg, anthropic.svg, airbnb.svg, spotify.svg, stripe.svg, figma.svg, notion.svg, linear.svg, vercel.svg, perplexity.svg, cursor.svg, mistralai.svg, huggingface.svg, nvidia.svg, duolingo.svg, meta.svg, google.svg, apple.svg (19) | `cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/<slug>.svg` | CC0-1.0 |
| openai.svg | `cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/openai.svg` (24×24 currentColor; matches the Simple Icons style). svgl also has `https://svgl.app/library/openai.svg` and `openai_dark.svg`. | MIT |
| exa.svg | `cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/exa.svg` (the colour variant `exa-color.svg` uses #1F40ED) | MIT |
| microsoft.svg | `https://svgl.app/library/microsoft.svg`. This is the **four-colour** squares mark, 256×256, and the only multi-colour file in the set. | svgl repo licence; the mark is Microsoft's |

**Missing: 1 of 23, Amazon.** It is absent from Simple Icons 16.40.0, from svgl (which only has Amazon Q and AWS) and from Lobe Icons (`amazon.svg` returns 404).

- **Best fallback for v1:** a generated lettermark "A" with `<title>Amazon</title>`.
- **Better if wanted:** hotlink at runtime with `https://cdn.brandfetch.io/domain/amazon.com/icon?c=<CLIENT_ID>` or `https://img.logo.dev/amazon.com?token=<key>`. Don't save that file locally; Brandfetch's terms forbid storing it.
- **Do not** substitute the AWS mark for Amazon-the-company stories. It is a different brand.

Notes for the prototype:
- The Simple Icons files have no `fill`. Style them with `svg { fill: currentColor }`, or inline them with `fill={'#'+hex}`.
- `mistralai.svg` and `huggingface.svg` use the Simple Icons slugs. Map the company IDs `mistral` and `hugging-face` to them in the manifest.

---

## 3. UI icon system

### 3.1 Comparison (counts from the pinned packages via jsDelivr's file listing, 2026-12-06)

| Set | npm (React) | Version | Licence | Icons | Weights / styles | Grid | Notes |
|---|---|---|---|---|---|---|---|
| **Phosphor** | `@phosphor-icons/react` | 2.1.10 | MIT | **1,512** | **6: Thin, Light, Regular, Bold, Fill, Duotone** | 256 (renders 24) | Each icon has a Fill twin, so active states (a saved bookmark) don't change the silhouette. Light reads as quiet and editorial. Has an IconContext provider for global weight/size. |
| Lucide | `lucide-react` | 1.88.0 | ISC | 2,506 | 1 style, adjustable `strokeWidth` | 24 | The shadcn default, so it looks like every AI-generated app. No filled variants, so active states need a hack. |
| Tabler | `@tabler/icons-react` | 3.55.0 | MIT | 5,525 outline + 1,373 filled | Outline + some Filled, adjustable stroke | 24 | The largest set. The style is more technical/dashboard, and filled coverage is partial. |
| Radix Icons | `@radix-ui/react-icons` | 1.3.2 | MIT | ~320 (count of `.d.ts` files in dist) | 1 | 15×15 | Crisp at 15px but small. Too few icons, and no releases since 1.3.x. |
| Heroicons | `@heroicons/react` | 2.2.0 | MIT | 324 | Outline 24, Solid 24, Mini 20, Micro 16 | 24/20/16 | Excellent quality, but only about 324 icons. Missing things like coins and mind-map nodes. |
| Iconoir | `iconoir-react` | 7.12.2 | MIT | 1,383 regular + 288 solid | Regular + partial Solid | 24 | Good design, but solid coverage is thin. |
| Hugeicons | `@hugeicons/react` + `@hugeicons/core-free-icons` | 1.1.10 / 4.4.0 | MIT (free set) | Free set ships "Stroke Rounded" only. The other styles are in the paid Pro tier (https://hugeicons.com). | 1 free | 24 | Weights and duotones are paywalled. |

### 3.2 Recommendation: Phosphor, Light weight by default

Why Phosphor fits "quiet controls" in a reels-style reader:

1. **A real weight axis.** Chrome over full-bleed cards (bookmark, source, share, menu, cost) should recede, and **Light** (1.5px-equivalent stroke at 24px) does that without looking spindly the way Thin does. Use **Regular** in the menu bar and nav. Use **Bold** only for gamification moments, such as a streak flame or XP.
2. **A Fill twin for every icon.** A bookmark toggles `weight="light"` → `weight="fill"` with the same geometry, which is the classic Instagram-save affordance. Lucide and Tabler can't do this cleanly.
3. **Duotone** helps with gamification badges and empty states without having to draw custom art.
4. It has the vocabulary this app needs: `BookmarkSimple`, `ArrowSquareOut` (full source), `ShareNetwork` / `Export` (share), `List` (menu), `Coins` / `CurrencyDollar` / `Receipt` (cost tracker), `TreeStructure` / `Graph` (mind map), `Path` / `Timer` (timeline), `Lightning`, `Fire`, `Trophy`. The five quiet-control icons were each fetched from `@phosphor-icons/core@2.1.1/assets/light/<name>-light.svg` → 200.
5. It is MIT-licensed, tree-shakeable (`@phosphor-icons/react/ssr` export for server components), and offers a global `<IconContext.Provider value={{ weight: 'light', size: 20 }}>`.

The quiet-controls spec:

| Control | Phosphor component | Default | Active / pressed | Size | Accessible name |
|---|---|---|---|---|---|
| Bookmark | `BookmarkSimple` | `weight="light"` | `weight="fill"` + `aria-pressed="true"` | 20 (44×44 hit area) | "Save story" / "Saved" |
| Full source | `ArrowSquareOut` | light | — | 18 | "Open original on {publisher}" |
| Share | `ShareNetwork` (Android-like) or `Export` (iOS-like) | light | — | 20 | "Share" |
| Menu | `List` | regular | — | 22 | "Menu" |
| Cost tracker | `Coins` (with a `$12.40` label) | light | `weight="duotone"` when over 80% of budget | 16 | "Spend this month: $12.40 of $100" |

Install and CDN:

```bash
npm i @phosphor-icons/react@2.1.10
```

```html
<!-- No-build prototype: icon font for one weight -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.2/src/light/style.css">
<i class="ph-light ph-bookmark-simple" aria-hidden="true"></i>
<!-- Raw SVG -->
https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/light/bookmark-simple-light.svg
```

**Runner-up: Lucide** (`lucide-react@1.88.0`; CDN `https://cdn.jsdelivr.net/npm/lucide-static@1.88.0/icons/<name>.svg`). Pick it only if the app ends up on shadcn/ui and you want zero friction. Expect to hand-roll a filled bookmark.

**Don't mix sets.** Brand marks (Simple Icons/Lobe) are a different family from UI icons, and that's fine. Within UI chrome, use only Phosphor.

---

## 4. Pinned references

| What | Package | Version | CDN |
|---|---|---|---|
| Brand marks | `simple-icons` | 16.40.0 | `https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/<slug>.svg` |
| AI brand marks | `@lobehub/icons-static-svg` | 1.107.0 | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/<name>.svg` (also on `unpkg.com`) |
| AI brand React | `@lobehub/icons` | 6.21.0 | — |
| svgl | API | — | `https://api.svgl.app?search=<q>`, `https://svgl.app/library/<file>.svg` |
| UI icons | `@phosphor-icons/react` | 2.1.10 | — |
| UI icons (web font) | `@phosphor-icons/web` | 2.1.2 | `https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.2/src/<weight>/style.css` |
| UI icons (raw SVG) | `@phosphor-icons/core` | 2.1.1 | `https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/<weight>/<name>-<weight>.svg` |

---

## 5. Logos added on 2026-12-15 (owner: "make sure all articles have company logos")

Every file below was rendered as the app draws it (a 44px and a 20px alpha mask in the ink colour) and checked by eye. Order of sources: the company's own site or press kit (SVG favicon, the header logo, `/icon.svg`), then Simple Icons 16.40.0 (CC0, traced from official assets), then svgl. A background tile was removed when the only official file had one, because the app uses the file as a mask; the edit column says what changed. PNG files are used only where the company offers no vector mark.

| File | Source kind | Source URL | Mark | Edit |
|---|---|---|---|---|
|  | None |  | None | — |
|  | None |  | None | — |
| a16z.png | official-site | https://d1lamhf6l6yk6d.cloudfront.net/uploads/2025/06/Favicon-%E2%80%94-270x270px.png | symbol | Favicon (270px) maroon tile removed via colour key; white mark kept as alpha. |
| amazon.svg | press-kit | https://assets.aboutamazon.com/59/21/d658597b447d97f8bc9aef3362e0/logo-inverse-1.svg | symbol | Removed the white 'amazon' lettering path; kept only the two smile/arrow paths, recoloured to #000, viewBox cropped to the smile. Wide (~3.7:1) mark so it is sm |
| asana.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/asana.svg | symbol | — |
| asml.svg | official-site | https://www.asml.com/images/icons/asml-logo.svg | wordmark | Converted <symbol> to standalone svg. |
| atlassian.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/atlassian.svg | symbol | — |
| block.svg | official-site | https://block.xyz/brand_reskin/favicon/reskin-064p.png and inline #blockLogo SVG | symbol | Rebuilt as an SVG of the 3x3 rounded-square grid (geometry from the site inline logo SVG, which matches the favicon). |
| boltz.svg | official-site | https://boltz.bio/favicon.svg | symbol | Removed pale green full-size background path and <title>. |
| booking-com.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/bookingdotcom.svg | symbol | — |
| canva.svg | svgl | https://svgl.app/library/canva.svg | symbol | Removed the purple gradient disc and defs; kept only the white C path. |
| cloudflare.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/cloudflare.svg | symbol | — |
| coderabbit.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/coderabbit.svg | symbol | — |
| cognition.svg | official-site | https://cognition.ai/icon.svg | symbol | Removed <style>, the inner-shadow <filter>/<defs> and filter attribute. |
| cyera.svg | official-site | https://www.cyera.com/ (inline header SVG) | symbol | Kept the two symbol paths from the header logo (wordmark paths dropped), cropped viewBox, fill #000. |
| deepseek.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/deepseek.svg | symbol | — |
| dropbox.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/dropbox.svg | symbol | — |
| fal.svg | official-site | https://fal.ai/ (inline nav logo svg.logo) | symbol | Header logo is 'fal' wordmark with an icon; kept only the icon path (data-nav-logo-spin), cropped viewBox to 0 0 47 48, fill-rule evenodd. |
| figure-ai.svg | official-site | https://www.figure.ai/ (inline nav logo svg.navigation__logo) | symbol | Removed class attribute only. |
| fis.svg | official-site | https://www.fisglobal.com/ (inline <symbol id="fis-icon-logo">) | wordmark | Unwrapped the <symbol> into a standalone svg. |
| flapping-airplanes.png | official-site | https://flappingairplanes.com/logo.png | symbol | Original is opaque white plane on black; converted luminance to alpha, cropped to the plane, halved to ~525px. |
| form-energy.png | official-site | https://formenergy.com/wp-content/uploads/2021/04/cropped-Form-favicon-1-192x192.png | symbol | — |
| gamma.svg | official-site | https://static.gamma.app/favicons/favicon_dark.svg | symbol | Removed the gradient circle background and clipPaths/defs; kept only the navy G path. |
| github.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/github.svg | symbol | — |
| granola.svg | svgl | https://svgl.app/library/granola-light.svg | symbol | — |
| greylock.svg | official-site | https://greylock.com/icon.svg | symbol | Removed full-size <rect> background; recoloured #EDEDED to #000. |
| harvey.png | official-site | https://www.harvey.ai/icons/brand-favicon.png | symbol | Raster edit: favicon is an opaque dark tile with a white H. Converted luminance to alpha so the white H is opaque and the tile is transparent; RGB set to black. |
| incident-io.svg | official-site | https://incident.io/ (inline header SVG, first path) | symbol | Kept only the flame path from the header logo (wordmark paths dropped), cropped viewBox to flame bbox, fill set to #000. |
| intel.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/intel.svg | wordmark | — |
| intercom.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/intercom.svg | symbol | — |
| kalshi.svg | official-site | https://kalshi.com/ (inline header SVG, 772x226) | wordmark | — |
| legora.png | official-site | https://framerusercontent.com/images/elnGMcnILqunq18YeceKXcSaGc.png (legora.com dark favicon) | symbol | Upscaled 64->256px with Lanczos; used only the alpha channel (shape is a 4-point sparkle on transparent). |
| lovable.svg | official-site | https://lovable.dev/favicon.svg | symbol | Official favicon is a gradient-filled heart clipped by a clipPath; extracted the clipPath outline as a single solid path (gradient/blur rects dropped). |
| lyft.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/lyft.svg | wordmark | — |
| openevidence.png | official-site | https://www.openevidence.com/favicon.ico | symbol | Official favicon is an opaque orange tile with a white OE; converted the white glyph to alpha (blue-channel ramp), orange tile removed, black ink, upscaled 48-> |
| openrouter.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/openrouter.svg | symbol | — |
| palantir.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/palantir.svg | symbol | — |
| railway.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/railway.svg | symbol | — |
| ramp.svg | official-site | https://ramp.com/ (inline header SVG, aria-label "Go to homepage") | symbol | Cropped the header wordmark SVG to only the final glyph subpath (the swoosh mark), new viewBox. |
| reddit.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/reddit.svg | symbol | — |
| rivian.png | official-site | https://rivian.com/favicon.ico (64x64 entry) | symbol | Extracted 64x64 icon, upscaled to 256px. |
| runway.png | official-site | https://runwayml.com/icon.png | symbol | Raster (320px) background tile removed: colour-keyed to alpha, mark recoloured black. No SVG symbol on site (header is wordmark only). |
| samsung.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/samsung.svg | wordmark | — |
| scale-ai.svg | official-site | https://scale.com/favicon.svg | symbol | Removed <style> (prefers-color-scheme fill rules); set fill=#000 on paths. |
| sequoia.png | official-site | https://framerusercontent.com/images/BjlCZkZ0WlX5JcURORpeyljjCmM.png | symbol | Apple-touch icon (256px) colour-keyed to alpha (white bg removed), recoloured black. |
| sierra.svg | official-site | https://sierra.ai/icon.svg | symbol | Removed <style> (dark-mode fill) and fill attributes; kept the single path. |
| slack.svg | official-site | https://a.slack-edge.com/1f40066/marketing/img/nav/logo.svg | symbol | — |
| soundcloud.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/soundcloud.svg | symbol | — |
| standard-intelligence.svg | official-site | https://si.inc/icon.svg | symbol | Extracted the light-theme path only (dropped dark variant, style block, titles), fill #000. |
| stratechery.png | official-site | https://i0.wp.com/stratechery.com/wp-content/uploads/2018/03/cropped-android-chrome-512x512-1.png | symbol | 512px favicon, orange background colour-keyed away; white pen nib kept. |
| techcrunch.svg | simple-icons | https://cdn.jsdelivr.net/npm/simple-icons@16.40.0/icons/techcrunch.svg | wordmark | — |
| usv.png | official-site | https://usv.com/apple-touch-icon.png | wordmark | Apple-touch icon (180px): green tile removed via colour key, white USV letters kept as alpha. |
| waymo.png | official-site | https://waymo.com/favicon.png | symbol | 256px favicon: white circle background colour-keyed away; the green/blue W is flattened to single-colour alpha. |
| wispr-flow.svg | official-site | https://cdn.prod.website-files.com/682f84b3838c89f8ff7667db/6a969571376525e3e58ab7c5_Flow_Logo-black.svg (wisprflow.ai header logo) | symbol | Kept only the 5 vertical-bar paths of the lockup, dropped the "Flow" text; cropped viewBox. |

**Still a letter mark:** Clay (clay.com offers only a 3D raster that masks to a blob), Mercor (mercor.com returns 403), Physical Intelligence (pi.website returns 429), SemiAnalysis (the favicon is a multi-colour tile that masks to a filled octagon), ChatPRD (48px gradient favicon only), The Boring Company (32px favicon only), CNBC (only the wordmark survives keying; rejected), Warner Bros. Discovery and Paramount (not attempted). A brand-kit SVG from the owner would fix any of them: drop it in `prototype/public/logos/<slug>.svg` and run `npm run build:companies`.

**Wordmarks (small at 14-20px):** asml, fis, kalshi (its symbol favicon returned 429), intel, lyft, samsung, techcrunch, usv.
