---
slug: uber
name: Uber
status: public
ticker: NYSE: UBER
domain: uber.com
logo: simple-icons:uber
sectors: [marketplace, mobility, delivery, autonomy, advertising]
---
# Uber
**Mission:** "We reimagine the way the world moves for the better" ([source: uber.com About us](https://www.uber.com/us/en/about/))

## Why it matters to a PM
- **Marketplace balancing with dynamic pricing.** Surge pricing and driver incentives balance rider demand against driver supply city by city, in real time. It is the textbook case of using price to fix liquidity, and of the trust cost that comes with it.
- **Uber One as cross-product glue.** One membership spans Rides, Eats and now travel. At GO-GET 2026 (2026-04-29) Uber added a 20% discount on a rolling list of about 10,000 hotels ([newsroom](https://www.uber.com/us/en/newsroom/go-get-2026/)). Use it to study how a bundle raises frequency (Q3 2026 trips per monthly active consumer: +2% YoY).
- **Hybrid autonomy: aggregate AVs instead of building them.** Uber puts partner robotaxis (Waymo in Austin and Atlanta, and others) on the same network as human drivers. Q3 2026: "approximately 700 fully driverless vehicles expected on Uber by year-end and over 2,000 in 2027" ([Q3 2026 release](https://www.sec.gov/Archives/edgar/data/1543151/000154315126000039/uberq326earningspressrelea.htm)). The 10-K names the counter-risk: Waymo also runs its own app ([10-K FY2025](https://www.sec.gov/Archives/edgar/data/1543151/000154315126000015/uber-20251231.htm)).
- **Changing the headline metric.** From Q1 2026, Uber replaced Adjusted EBITDA with Non-GAAP Operating Income and Non-GAAP EPS. The new measures now include depreciation and stock-based compensation ([8-K, 2026-01-12](https://www.sec.gov/Archives/edgar/data/1543151/000154315126000005/uber-20260112.htm)). This is a case of a company choosing a tougher scorecard on purpose.
- **Contracts as product surface.** "Business model changes" cut Q3 2026 revenue growth by 8 points (Gross Bookings +20%, revenue +10%). Changes to driver contracts and who counts as merchant of record show up straight in the P&L.

## Decisions worth studying (last ~24 months)
- **2025-03-04: Waymo goes live on Uber in Austin** (Atlanta followed). Riders opt in to be matched with an AV ([Uber blog](https://www.uber.com/us/en/blog/waymo-on-uber/)). Interpretation: Uber is renting autonomy rather than owning it. Trade press later reported that Waymo will end exclusivity and launch its own app ([The Next Web, 2026-07-25](https://thenextweb.com/news/waymo-uber-exclusivity-ends-austin-atlanta-robotaxi)) (secondary).
- **2026-01-12: Replaced Adjusted EBITDA** with Non-GAAP Operating Income and EPS as the headline profit measures ([8-K](https://www.sec.gov/Archives/edgar/data/1543151/000154315126000005/uber-20260112.htm)).
- **2026-04-29: GO-GET 2026 product event**, which pushed Uber One into hotels and travel ([newsroom](https://www.uber.com/us/en/newsroom/go-get-2026/)).
- **2026-09-15: Raised €4.5B in senior notes** across five tranches ([8-K](https://www.sec.gov/Archives/edgar/data/1543151/000155278126000486/e26383_uber-8k.htm)). Interpretation: cheap long-dated debt to pay for supply and AV fleet investment. Trade press reported a commitment of more than $10B to AV fleets (secondary).
- **2026-11-04: Q3 2026 results.** Fifth straight quarter of 20%+ Gross Bookings growth. Non-GAAP operating margin hit a record 3.9% of Gross Bookings. Management said its AV focus is "now on commercial execution" ([release](https://www.sec.gov/Archives/edgar/data/1543151/000154315126000039/uberq326earningspressrelea.htm)).

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Engineering blog | https://www.uber.com/us/en/blog/engineering/ | Not found (/rss/ returns 404) | Free. XFO `ALLOW-FROM https://*.uber.com/` and CSP frame-ancestors limited to self/Uber CDNs, so external iframes are blocked. Uber-owned images; link out |
| Newsroom | https://www.uber.com/us/en/newsroom/ | Not found | Free. Same frame policy (blocked). Media assets are for press; check terms before reuse |
| Investor relations | https://investor.uber.com/ (403 to curl, linked from Uber's own earnings release) | SEC Atom: https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=1543151&type=8-K&count=40&output=atom | Free. XFO SAMEORIGIN |
| 10-K FY2025 (filed 2026-02-13) | https://www.sec.gov/Archives/edgar/data/1543151/000154315126000015/uber-20251231.htm | — | Free. sec.gov XFO SAMEORIGIN; needs a declared User-Agent |
| Q3 2026 earnings release (8-K Ex. 99.1, 2026-11-04) | https://www.sec.gov/Archives/edgar/data/1543151/000154315126000039/uberq326earningspressrelea.htm | — | Free. XFO SAMEORIGIN |
| 10-Q Q3 2026 | https://www.sec.gov/Archives/edgar/data/1543151/000154315126000041/uber-20260930.htm | — | Free |
| Developer docs | https://developer.uber.com/ (unverified: returned 200 on first check, 404 on recheck 2026-12-06) | Not found | XFO SAMEORIGIN, frame-ancestors 'self' |

## Independent coverage to watch
- Stratechery, [An Interview with Uber CEO Dara Khosrowshahi About Aggregation and Autonomy](https://stratechery.com/2025/an-interview-with-uber-ceo-dara-khosrowshahi-about-aggregation-and-autonomy/) (2025). Subscriber-only interview. Also [Robotaxis and Suburbia](https://stratechery.com/2025/robotaxis-and-suburbia/) and the [Uber tag page](https://stratechery.com/company/uber/).
- Lenny's Podcast, [Why Uber's CPO delivers food on weekends (Sachin Kansal)](https://www.lennysnewsletter.com/p/why-ubers-cpo-delivers-food-on-weekends-sachin-kansal). Free episode page. CSP frame-ancestors limited to Substack.
- Lenny's Newsletter, [Marketplace lessons from Uber, Airbnb…](https://www.lennysnewsletter.com/p/marketplace-lessons-from-uber-airbnb). Partly paywalled.
- The Verge, [Uber coverage stream](https://www.theverge.com/uber). Free. Frame-ancestors limited to Verge domains.
