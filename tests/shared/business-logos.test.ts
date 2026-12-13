// tools/business-logos.mjs and the bundled business.generated.ts (plan 2026-12-12, Task 2).
import { describe, expect, it } from 'vitest';
import { collectLogoSlugs, resolveLogos } from '../../tools/business-logos.mjs';
import { BUSINESS, SI_LOGOS } from '../../prototype/src/data/business.generated';
import { BusinessModelSchema } from '../../shared/business';

const ICONS = {
  siAmazon: { slug: 'amazon', title: 'Amazon', path: 'M0 0h24v24H0z', hex: 'FF9900' },
  siTwitch: { slug: 'twitch', title: 'Twitch', path: 'M1 1h2v2H1z', hex: '9146FF' },
};

describe('business logos', () => {
  it('collects every si: logo from rows, items, bets and the company itself', () => {
    expect(collectLogoSlugs({ logo: 'si:amazon', rows: [{ logo: 'si:twitch', inside: [{ logo: 'si:jira' }] }, { mono: 'Ss' }], bets: { items: [{ logo: 'si:twitch' }] } })).toEqual(['amazon', 'jira', 'twitch']);
  });

  it('resolves a known slug and reports an unknown one, which falls back to a monogram', () => {
    const { logos, missing } = resolveLogos(['amazon', 'nope'], ICONS);
    expect(logos).toEqual({ amazon: { title: 'Amazon', path: 'M0 0h24v24H0z' } });
    expect(missing).toEqual(['nope']);
  });

  it('the bundle carries the models and the Simple Icons paths they reference, and nothing fetched at runtime', () => {
    expect(Object.keys(BUSINESS)).toEqual(expect.arrayContaining(['amazon', 'exa']));
    for (const m of Object.values(BUSINESS)) expect(BusinessModelSchema.safeParse(m).success).toBe(true);
    const used = collectLogoSlugs(BUSINESS);
    // Every bundled path is one a model uses; a slug Simple Icons lacks renders as a monogram instead.
    expect(used).toEqual(expect.arrayContaining(Object.keys(SI_LOGOS)));
    expect(Object.keys(SI_LOGOS).length).toBeGreaterThan(used.length / 2);
    expect(SI_LOGOS.amazonwebservices!.title).toBe('Amazon Web Services');
    expect(SI_LOGOS.amazon!.path).toMatch(/^M[\d.]/);
  });
});
