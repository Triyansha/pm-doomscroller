---
title: "2026.49: Agent Questions"
url: https://stratechery.com/2026/agent-questions/
publisher: Stratechery
author: "Andrew Sharp (weekly 'This Week in Stratechery' roundup; blurbs signed 'Andrew Sharp' / 'AS'). Featured free article by Ben Thompson."
published_date: 2026-12-04   # og meta article:published_time = 2026-12-04T18:00:00+00:00 ; sidebar "Friday, December 4, 2026"
companion_article:
  title: "Agentic Commerce and Cart Construction"
  url: https://stratechery.com/2026/agentic-commerce-and-cart-construction/
  author: Ben Thompson (first-person Stratechery Article)
  published_date: 2026-11-30   # article:published_time 2026-11-30T11:00:00+00:00
subject_companies: [Anthropic (Claude used as the shopping agent), Amazon (Alexa for Shopping, AWS), Meta (Muse), Stripe (Link data), Shopify]
paywall: >
  Partial. The "Agent Questions" roundup page itself is free and the featured Article
  "Agentic Commerce and Cart Construction" is free in full. GATED (Stratechery Plus, $15/mo or $150/yr):
  "AWS re:Invent, Structural Security, Ergo" (Dec 2 Update), "An Interview With AWS CEO Matt Garman"
  (Dec 3), "Eero Enterprise, The AI Software Paradigm..." Update, all Sharp Tech / Dithering / Sharp China
  episodes linked from the roundup (passport.online / sharptech.fm member links). The Sharp China episode
  is described as "outside the paywall" this week.
iframe_embeddable: >
  Technically yes: `curl -sI` and a GET with browser UA on both URLs return HTTP/2 200 with NO
  X-Frame-Options and NO Content-Security-Policy header. But Stratechery Terms forbid republishing or
  showing material "in public" except Permitted Sharing, so default to external link + excerpt.
image_reuse: >
  Restricted. https://stratechery.com/terms-of-service/ : "reproduce, duplicate, copy, or otherwise exploit
  material ... for a commercial purpose" is prohibited; Permitted Sharing allows "a reasonable excerpt ...
  provided such publication includes attribution and link", excerpt "not to exceed 40% of content", and
  screenshots of partial content for social sharing "no more than four times per month" with attribution.
  The roundup header photo is a Getty Images photo (credited "Noah Berger/Getty Images for Amazon Web
  Services") - not reusable.
---

## What this page actually is

"Agent Questions" is not a standalone essay: it is issue 2026.49 of the free Friday roundup "This Week in Stratechery". Its main free content is a summary of "Agentic Commerce and Cart Construction" (Nov 30, 2026), which is free in full. This fact sheet uses both. Everything else the roundup links to is paywalled; only titles and one-line descriptions are public.

## Core decision

The decisions being judged are how consumer AI agents should make money from commerce. Amazon decided to put ads inside its shopping agent (Alexa for Shopping). Meta decided to launch its Muse agent with a promise to keep it away from its ad systems. Ben Thompson argues both choices miss the point: the value is a trusted "partner" agent that builds carts across many stores, which pushes toward paid agents (a smaller market) or Meta-style feed ads kept outside the conversation.

## Reported facts

From the "Agent Questions" roundup (2026-12-04):
- The roundup goes out "every Friday"; "highlighted links are free for everyone". (intro)
- Andrew Sharp: Thompson argues "current definitions are too narrow, and reliance on contemporary metrics is myopic." ("Commerce and Definitions")
- The AWS CEO Matt Garman interview "was recorded one week early", so it missed "this week's surprise release of Ergo, a new open weights model". ("Amazon's Full Stack Approach")
- Wednesday's Update argued that if "serving compute ultimately becomes a commodity business", that resembles the business AWS has led "for the past 20 years". (same section)
- Lists four Stratechery pieces that week: Agentic Commerce and Cart Construction; Eero Enterprise / AI Software Paradigm; AWS re:Invent, Structural Security, Ergo; Garman interview. ("Stratechery Articles and Updates")

From "Agentic Commerce and Cart Construction" (2026-11-30):
- Quoting Stripe chief economist Ernie Tedeschi on X: Black Friday (Nov 27) was "the single busiest day for agentic commerce thus far" with volume up 36% and transaction count up 32% versus the prior peak day (Wed Nov 25). (opening)
- Same post, vs. the prior Friday (Nov 20): agentic spend +95% ("nearly doubled"); agentic shoppers made 71% more purchases; shoppers using agents grew 49%; one-third were making their first-ever agentic purchase. (opening)
- Quoting Yahoo! Finance: Shopify president Harley Finkelstein said merchants were processing "roughly $2.3 million a minute", about 27,000 orders and 74,000 items a minute; about 26,000 merchants had their best sales day of the year (snapshot before peak hours). (opening)
- Finkelstein: Shop app sales via AI agents were "up about 3.3 times from a year earlier"; called it "the first real Black Friday where Agentic is playing a real role." (opening)
- Eric Seufert (Nov 28, 2026 on X): "Is this not an utterly disappointing outcome?" (opening)
- Seufert's MDM.co taxonomy: hard agentic commerce (agent shops and buys autonomously), soft agentic commerce (user picks, agent checks out), agentic discovery (user checks out on retailer site). (section "Defining Agentic Commerce")
- Thompson: Seufert's definitions are "over-indexed on the transaction, which, to my mind, is the least compelling part of agentic commerce." (same)
- Human analogue: Thompson's producer Jim filled a B&H cart for studio gear and Thompson "clicked buy". (section "A Human Agent")
- AI example: a Claude session on 2026-11-19 ended with two carts and "Nothing is checked out": Amazon $96.93 (microSD cards, heatsinks, SmallRig mounts, Cat 6A cable) and PiShop $336.80 before shipping; total "$433.73 plus PiShop's shipping". (section "An Agentic Partner")
- The design iterated "from USB displays to HDMI ones" and ended with "PoE-powered Raspberry Pi panels in a 3D-printed housing", with several subagent research sessions. (same)
- "According to Claude I've made 7 large purchases": one with eight suppliers, two with seven, another with six; one involved "hundreds of items". In each, Thompson clicked Buy, so none counted as agentic commerce. (same)
- Key reframe: Seufert treats requirements and preferences "as inputs to commerce"; Thompson's are "themselves outputs of an agentic process". (same)
- Amazon announcement quoted: Alexa for Shopping has "access to hundreds of millions of products", can "check up to a full year of price history" and act "from purchasing items when the price is right" to weekly groceries; now also available by text. (section "Why V1 Sucks"; source: aboutamazon.com)
- "Amazon is already putting ads into Alexa for Shopping", which Thompson calls "reasonable for an agent that does nothing but transact". (section "Partner vs. Purchaser")
- Meta's Muse launch post (Sept 2026) promised: "Muse doesn't share a person's conversations or the data in their VM with Meta's ad systems." Thompson calls it "one disastrous line". (section "Meta's Opportunity")
- Mark Zuckerberg "wants to take a meaningful percentage of Muse transactions"; Thompson notes "Muse transactions are being blocked left-and-right." (section "Partner vs. Purchaser")
- Long-tail retailers that block agents: "they don't have an advertising business to protect, like Amazon". (same)
- Paying for the agent "limits the market: most people aren't willing to pay" (consumer, not enterprise). (same)
- Sponsor block (Stripe Link data): Thanksgiving agentic spend was "in line with the previous Thursday"; retail's share of agentic spending was double its October average; purchases ranged "from under $1 to over $10,000". (closing "Presented by" block; note this is paid sponsor copy)

Timeline (dated events in or linked from the sources):
- 2012: Facebook IPO with ads beside content; mobile listed as a risk factor in the S-1. (quoted from Thompson's 2020 "Playing on Hard Mode")
- 2024: Thompson's "Enterprise Philosophy and the First Wave of AI" argued the better analogy is 1970s enterprise IT. (quoted)
- Sept 2026: Meta introduces Muse with the no-ad-systems promise. (about.fb.com link, dated /2026/09/)
- 2026-11-19: Stratechery Interview with Eric Seufert about agentic commerce. (stratechery.com listing)
- 2026-11-19/20: Thompson's Claude cart-construction session. (transcript timestamps)
- 2026-11-25: prior peak agentic day; 2026-11-27 Black Friday record. (Tedeschi)
- 2026-11-30: "Agentic Commerce and Cart Construction" published.
- 2026-12-02/03: AWS re:Invent Update (Ergo model) and Garman interview (paywalled).
- 2026-12-04: "Agent Questions" roundup.

## Mechanism

As stated by Thompson: a user works through a problem with a general agent over many turns, so the agent learns the requirements ("outputs of an agentic process"). The agent then researches suppliers and builds carts across several retailers, often obscure long-tail sites. The human clicks Buy, so today's metrics (which count only agent-completed transactions) miss this behaviour. Because the same agent holds deep context ("access to every single electronic item in my house"), it is well placed to show the user things they didn't know they wanted. Thompson's view is that this demand generation should be monetised through lean-back feed ads (Instagram) rather than ads inside the lean-forward agent conversation.

## Alternatives & tradeoffs mentioned or implied

Reported (Thompson's argument):
- **Ads inside the agent (Amazon Alexa for Shopping).** Fine for a pure transaction bot. For a trusted partner, it makes users "wonder if the recommendations are incentivized by a third party".
- **Take rate on transactions (Zuckerberg's Muse aim).** Transactions "aren't the culmination of agentic shopping — cart construction is", and merchants block Muse checkouts.
- **User pays for the agent and for the goods.** Elegant, and the long tail and Shopify win. But it "limits the market".
- **Free agent funded by ads outside the conversation (Instagram feed using Muse data).** Thompson's preferred answer. It conflicts with Meta's public promise.
- **Enterprise vs. consumer.** Enterprise agents are about automating existing needs. Consumer agentic commerce is "economically expansionary".

Interpretation (ours, not in the source):
- Anthropic (whose Claude ran the example) has committed to no ads (see `anthropic-claude-ad-free.md`). It sits in Thompson's "user pays" bucket, which is the model he says limits reach.
- Metric to challenge: "agentic GMV" as Stripe and Shopify define it. Human-clicked, agent-built carts are invisible to it.
- Uber's Q3 2026 remarks take the merchant side of this question (see `uber-q3-2026-av-commercialization.md`). Uber will work with third-party agents only "selectively", to keep its direct relationship with customers.

## Screenshots/images

- https://i0.wp.com/stratechery.com/wp-content/uploads/2026/12/GettyImages-2307265617-scaled.jpg is the roundup header photo (AWS event, Getty Images). Reuse: NO (Getty licence).
- https://i0.wp.com/stratechery.com/wp-content/uploads/2026/11/agentic-cart-1.png?resize=1186%2C1616&ssl=1 is an image wrapped in a link to Seufert's X post (x.com/eric_seufert/status/2119610865364201815), introduced with "back to Seufert". Its exact contents were not inspected: it is probably a screenshot of that post. Reuse: no (Stratechery terms plus third-party tweet). Link to the tweet instead.
- https://i0.wp.com/stratechery.com/wp-content/uploads/2019/02/Screen-Shot-2019-02-07-at-8.32.53-PM.png?resize=1024%2C306&ssl=1 is an old banner-ads-beside-text screenshot, used to show "V1" ad formats. Reuse: no.
- https://i0.wp.com/stratechery.com/wp-content/uploads/2021/11/twitter-1.png?resize=857%2C500&ssl=1 is Thompson's 2021 Twitter vs. Instagram (lean-forward vs. lean-back) diagram. Reuse: no. Reconstruct it as an original diagram and label it a reconstruction.
- https://i0.wp.com/stratechery.com/wp-content/uploads/2026/11/HYPACqAXEAA5q6-.jpeg?resize=1540%2C1114&ssl=1 is a Stripe/Link chart of agentic spending around Thanksgiving and Black Friday (sponsor block). Reuse: not permitted by Stratechery. Stripe's original is on Tedeschi's X post.
- A transcript attachment (text, not an image) is at https://stratechery.com/wp-content/uploads/2026/11/ben-claude-hotshoe-display.txt.

## Related primary sources

- Free Article: https://stratechery.com/2026/agentic-commerce-and-cart-construction/
- Stripe / Tedeschi data: https://x.com/ernietedeschi/status/2126761033972727947
- Shopify Black Friday comments (Yahoo! Finance): https://finance.yahoo.com/technology/ai/articles/shopify-says-ai-shopping-agents-145202000.html
- Seufert's taxonomy: https://mdm.co/conditions-for-agentic-commerce/
- Amazon Alexa for Shopping text-to-shop: https://www.aboutamazon.com/news/retail/alexa-for-shopping-text-to-shop
- Meta Muse launch: https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/
- Stratechery Interview with Eric Seufert (Nov 19, 2026; gated): https://stratechery.com/2026/an-interview-with-eric-seufert-about-agentic-commerce/
- AWS re:Invent Update (Dec 2; gated): https://stratechery.com/2026/aws-reinvent-structural-security-containing-agents/
- Garman interview (Dec 3; gated): https://stratechery.com/2026/an-interview-with-aws-ceo-matt-garman-about-awss-past-and-future/
- Earlier free context: "A Script for Mark Zuckerberg" https://stratechery.com/2026/a-script-for-mark-zuckerberg/ ; "Apps, Agents, and Aggregation" (2026-09-28) https://stratechery.com/2026/apps-agents-and-aggregation/
- Stratechery terms: https://stratechery.com/terms-of-service/
