import { describe, expect, it } from 'vitest';
import { bands, hamming, simhash64 } from '../../shared/simhash';

const ARTICLE = `Today we are announcing a new pricing model for teams that use our analytics product every day.
Starting next month, every workspace moves from per-seat billing to usage-based billing that counts the events
your product sends rather than the number of people who log in. We made this change after two years of
conversations with customers who told us the seat model punished them for inviting colleagues from support,
sales and design to look at the same dashboards. Under the new model anyone in the company can join a workspace
for free, and the bill tracks the value the product creates instead of the size of the org chart. Existing
customers keep their current contract until renewal, and at renewal they can choose whichever plan is cheaper
for them. We expect most small teams to pay less and a handful of very large customers with heavy event volumes
to pay more, which is why we are giving everyone a ninety day window to model their costs with a new estimator.
The estimator reads the last six months of event history and projects the monthly invoice under both plans so
finance teams can compare them side by side before they commit to anything. We also heard that surprise overages
were the biggest fear with usage pricing, so every plan now includes a hard spending cap that admins set, plus
email alerts at fifty, eighty and one hundred percent of the cap. When a workspace reaches its cap we keep
ingesting events and keep dashboards working, and we simply stop charging until the next billing period starts.
Our product, engineering and finance teams spent the last quarter testing this with forty design partners, and
the clearest signal was that adoption inside those companies doubled once seats stopped being a gate. That is the
outcome we care about most, because a product that more people use is a product that more people improve.
A few details for administrators. Usage is measured per workspace and rolls up to the organisation, so a company
with several workspaces sees one invoice with a line for each of them. Events from test and staging environments
are free as long as they are sent to a project marked as non-production, which several partners asked for because
their continuous integration runs were inflating their bills. Historical data stays where it is, and nothing about
retention or export changes with this announcement. Single sign-on, audit logs and the data warehouse sync remain
part of the enterprise plan, and we are not moving any existing feature behind a new paywall. If you buy through a
reseller or a cloud marketplace, your account manager will contact you directly before anything changes, and the
same ninety day window applies. Finally, we know pricing changes are stressful even when most people end up paying
less. We will host open office hours every Thursday for the next three months where anyone can bring their numbers
and walk through the estimator with someone from our finance team, and we will publish a summary of the questions
we hear most often so that the answers are easy to find. Thank you to every customer who pushed us on this, and to
the design partners who spent hours with half finished invoices to help us get the details right before launch.`;

describe('simhash64', () => {
  it('simhash of a syndicated copy with a different footer is within 3', () => {
    const original = `${ARTICLE}\nFollow our blog for more product news.`;
    const syndicated = `${ARTICLE}\nRepublished here with the author's permission.`;
    expect(hamming(simhash64(original), simhash64(syndicated))).toBeLessThanOrEqual(3);
  });

  it('unrelated texts are > 10 apart', () => {
    const other = `The city council voted on Tuesday to extend the night bus network to three new neighbourhoods
on the east side, after a year of petitions from shift workers who said the last train left them stranded.
The pilot runs for twelve months, with buses every twenty minutes between midnight and five in the morning,
and the transit agency will publish ridership numbers each quarter so residents can judge whether it works.`;
    expect(hamming(simhash64(ARTICLE), simhash64(other))).toBeGreaterThan(10);
  });

  it('is a deterministic unsigned 64-bit value, insensitive to case and whitespace', () => {
    const h = simhash64(ARTICLE);
    expect(h).toBe(simhash64(ARTICLE.toUpperCase().replace(/\s+/g, '  ')));
    expect(h >= 0n && h < 1n << 64n).toBe(true);
  });
});

describe('hamming and bands', () => {
  it('hamming counts differing bits', () => {
    expect(hamming(0n, 0n)).toBe(0);
    expect(hamming(0b1011n, 0b0001n)).toBe(2);
    expect(hamming(0n, (1n << 64n) - 1n)).toBe(64);
  });

  it('bands splits into four 16-bit integers, low band first', () => {
    expect(bands(0x0123_4567_89ab_cdefn)).toEqual([0xcdef, 0x89ab, 0x4567, 0x0123]);
    expect(bands((1n << 64n) - 1n)).toEqual([65535, 65535, 65535, 65535]);
  });
});
