---
title: "Our approach to advertising and expanding access to ChatGPT"
url: https://openai.com/index/our-approach-to-advertising-and-expanding-access/
publisher: OpenAI (company announcement)
author: Fidji Simo (byline on page)
published_date: 2026-01-16   # on-page dateline "January 16, 2026"
follow_up_posts:
  - {title: "Testing ads in ChatGPT", url: "https://openai.com/index/testing-ads-in-chatgpt/", original: 2026-02-09, updates: [2026-03-26, 2026-05-07, 2026-08-11]}
  - {title: "A milestone in expanding access to AI", url: "https://openai.com/index/expanding-access-to-ai-with-chatgpt-ads/", published: 2026-08-31}
subject_companies: [OpenAI]
paywall: none
iframe_embeddable: >
  No. Response header `content-security-policy: ... frame-ancestors 'none'; ...` (HTTP/2 200; seen with
  both plain `curl -sI` and a browser-UA GET). No X-Frame-Options header, but CSP frame-ancestors 'none'
  blocks framing.
image_reuse: >
  No explicit licence for blog images found. https://openai.com/brand/ governs OpenAI marks: "Use the
  logo exactly as provided and acknowledge that it belongs to OpenAI", and no use "without permission or
  outside OpenAI's terms". It does not grant rights to blog imagery. Treat images as all rights reserved:
  link out, or show a credited thumbnail only after a permission check. Note that the inline images are
  OpenAI's own illustrative ad MOCKUPS, not screenshots of live ads.
---

## Core decision

OpenAI chose to fund free and low-cost ChatGPT access with ads, a step it had not taken before. Ads appear only on the Free and the new $8/month Go tiers. Every paid tier above Go stays ad-free, and OpenAI publicly committed that ads never influence answers. The tradeoff: ad revenue to pay for "fewer usage limits" for non-paying users, against the risk to user trust in a product people use for personal, high-stakes questions.

## Reported facts

From the Jan 16, 2026 post:
- ChatGPT Go "has launched in 171 countries since August"; it is now coming to the U.S. and "everywhere ChatGPT is available" at "$8 USD/month". (para 2)
- Go includes "expanded access to messaging, image creation, file uploads and memory". (para 2)
- Plan: "start testing ads in the U.S. for the free and Go tiers" in "the coming weeks". (para 2)
- "Plus, Pro, Business, and Enterprise subscriptions will not include ads." (para 2)
- Five principles: Mission alignment, Answer independence, Conversation privacy, Choice and control, Long-term value. ("Our ads principles")
- Answer independence: "Ads do not influence the answers ChatGPT gives you." Ads are "always separate and clearly labeled". (principles)
- Privacy: "we never sell your data to advertisers." (principles)
- Choice: users can "turn off personalization" and "clear the data used for ads"; there will always be "a paid tier that's ad-free". (principles)
- Long-term value: "We do not optimize for time spent in ChatGPT." (principles)
- First format: ads "at the bottom of answers" when there is "a relevant sponsored product or service based on your current conversation". (after principles)
- Exclusions: no ads for users who say or are predicted to be under 18. Ads are not eligible "near sensitive or regulated topics like health, mental health or politics". (same)
- Future: "you might see an ad and be able to directly ask the questions you need to make a purchase decision." (closing)
- "Our enterprise and subscription businesses are already strong... ads can play a part". (closing)

From "Testing ads in ChatGPT" (orig. Feb 9, 2026 plus dated updates):
- 2026-02-09: the test begins in the U.S. for "logged-in adult users on the Free and Go subscription tiers". Plus, Pro, Business, Enterprise, and Education will not have ads.
- Opt-out path: upgrade, or "opt out of ads in the Free tier in exchange for fewer daily free messages". ("Mission alignment")
- Ad selection during the test matches advertiser ads to "the topic of your conversation, your past chats, and past interactions with ads". (Answer independence section)
- Advertisers "only receive aggregate information" such as views or clicks. (Conversation privacy)
- 2026-03-26 update: "no impact on consumer trust metrics, low dismissal rates of ads". Pilots expand to Canada, Australia, and New Zealand.
- 2026-05-07 update: plan to expand pilots to the UK, Mexico, Brazil, Japan, and South Korea.
- 2026-08-11 update: ChatGPT Ads "has now launched" in those five markets.

From "A milestone in expanding access to AI" (Aug 31, 2026):
- "In less than 200 days after launch, ChatGPT Ads has reached $1 billion in annualized revenue run rate."
- Used by "tens of thousands of advertisers". Self-serve Ads Manager is opening across India, Europe, the Middle East, and North Africa.
- The ad-supported free tier "helps keep ChatGPT available to more than 1 billion weekly active users."
- Available in "over 40 countries". More than 50 technology and measurement partners.
- "The introduction of Ads Manager in May" opened the platform to SMBs, now "a material share of the business".
- "CPC and outcome-optimized bidding now account for the majority of campaigns". Pixel and Conversions API are in use.
- Example results: an ecommerce advertiser saw "3x return on ad spend" over 28 days. A tech partner reported ">80% of ad-driven ChatGPT traffic is from new customers".
- Depending on country and settings, the system "may also use context from the user's broader ChatGPT experience".

Timeline:
- Aug 2025: ChatGPT Go starts rolling out (per "171 countries since August"). Introducing Go post: https://openai.com/index/introducing-chatgpt-go/
- 2026-01-16: ads principles announced, Go launched in the U.S.
- 2026-01-20: Stratechery Update "Ads in ChatGPT, Why OpenAI Needs Ads, The Long Road to Instagram" (paywalled). The public teaser says the delay means "the ads aren't yet the right ones".
- 2026-02-04: Anthropic publicly commits Claude to no ads (see `anthropic-claude-ad-free.md`).
- 2026-02-09: U.S. ad test begins.
- 2026-03-26: early results; expansion to CA/AU/NZ.
- May 2026: Ads Manager launched (per the Aug 31 post). 2026-05-07: next markets announced.
- 2026-08-11: live in the UK, MX, BR, JP, and KR.
- 2026-08-31: $1B annualized run rate, 40+ countries.
- 2026-09-15: Stratechery Update "OpenAI Ads, Amazon Ads in ChatGPT, Walmart to Accept Apple Pay" (paywalled). Teaser: "ChatGPT ads are working, and solve Amazon's biggest problem with chatbots."

## Mechanism

As stated by OpenAI: serving free and Go users costs "significant infrastructure and ongoing investment". Ads fund that, which lets OpenAI loosen usage limits for non-payers. An ad is chosen by matching submitted advertiser ads to the current conversation topic, plus past chats and ad interactions (and, by Aug 31, broader ChatGPT context where enabled). It is shown below the answer, labelled as sponsored and separate. Advertisers see only aggregate performance data. Users can dismiss ads, see why they got one, clear ad data, turn off personalization, or pay to remove ads. The Free tier can also opt out in exchange for fewer free messages. As the system scaled, buying moved from managed and agency sales to self-serve Ads Manager, with CPC and outcome bidding and conversion measurement (Pixel, Conversions API).

## Alternatives & tradeoffs mentioned or implied

Reported:
- **Ads vs. pure subscription.** OpenAI frames ads as "one pillar" of a diversified model alongside subscriptions, enterprise, and API. Anthropic chose subscriptions and enterprise only, saying ads "would introduce incentives" that work against helpfulness.
- **Ad-free escape hatches.** Pay for Plus or Pro, or (Free tier) accept fewer daily messages.
- **Format choice.** Ads below the answer and separated from it, not woven into the answer. A conversational ad format is a stated future direction.
- **Safety scoping.** Excluding minors and sensitive topics gives up inventory in exchange for trust.
- **Stratechery (teasers only).** Moving late makes it riskier, and the current ads "aren't yet the right ones". By September they are "working".

Interpretation (ours):
- "Answer independence" can be checked for placement but is hard for users to verify for influence. Anthropic's post argues exactly this.
- Using "past chats" for targeting is in tension with the "conversation privacy" framing, even though advertisers never see chats. Worth a card on what "private from advertisers" does and does not mean.
- Test idea: compare retention and trust scores for Free users who opt out of ads (fewer messages) against those who keep ads.

## Screenshots/images

- https://images.ctfassets.net/kftzwdyauwt9/73QmMtFD4PrKmQkzxO5ErF/8aa0bb1d0112715bce00b13a0d9b80ef/OAI_Ad_Blog_Inline-AdMock2_16x9_V2.png is an illustrative ad mockup ("what the first ad formats we plan to test could look like"). Reuse: not explicitly permitted.
- https://images.ctfassets.net/kftzwdyauwt9/1oiSiUkLymK0xlEOWcJubw/1a99295f8d50f2bcfd82fda2f3bcf851/OAI_Ad_Blog_Inline-AdMock1_16x9_V2.png is a second mockup (conversational ad concept). Same status.
- https://images.ctfassets.net/kftzwdyauwt9/5s44WB2F1IO0YAfgRqAiBa/21d496f2d34f61eeef89b59c8129db19/OAI_Ads_Blog_OpenGraph_1200x630.png is the OG/share image.
- From the "Testing ads" post: https://images.ctfassets.net/kftzwdyauwt9/4A3jICYim83c9WUZG3vapA/0039df14fd68cebc447f689effce8e83/10.png (ad shown next to an answer, Answer independence section) and https://images.ctfassets.net/kftzwdyauwt9/LrJfR8gAl5GVhXW9kg8Ol/82eea05cdef9a1bf9ee213931e839e99/12.png (ad controls, Choice and control section). Contents were inferred from their section placement and not inspected visually. Reuse: not explicitly permitted.

## Related primary sources

- Testing ads in ChatGPT (with dated updates): https://openai.com/index/testing-ads-in-chatgpt/
- $1B run-rate post: https://openai.com/index/expanding-access-to-ai-with-chatgpt-ads/
- Introducing ChatGPT Go: https://openai.com/index/introducing-chatgpt-go/
- Advertiser sign-up: https://ads.openai.com/ ; Ads Manager availability: https://help.openai.com/articles/20001245-ads-manager-availability
- Brand guidelines: https://openai.com/brand/
- Stratechery (paywalled, teaser only): https://stratechery.com/2026/ads-in-chatgpt-why-openai-needs-ads-the-long-road-to-instagram/ and https://stratechery.com/2026/openai-ads-amazon-ads-in-chatgpt-walmart-to-accept-apple-pay/
- Counter-decision: https://www.anthropic.com/news/claude-is-a-space-to-think
