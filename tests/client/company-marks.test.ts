// Company marks (owner, 2026-12-15): no cue glyph may pass for a company logo, every company has a sourced
// mission, and the companies stories were missing logos for now have one.
import { describe, expect, it } from 'vitest';
import { CUE_ICONS } from '../../prototype/src/components/Cue';
import { COMPANIES, companyBySlug } from '../../prototype/src/data/companies';
import KNOWN from '../../server/generated/company-slugs.json';
import { withKnownCompanies } from '../../server/library/known-companies';

describe('company marks', () => {
  it("the 'stack' cue is not Phosphor's Stack, which reads as the Databricks logo", () => {
    expect((CUE_ICONS.stack as { displayName?: string }).displayName).toBe('Cards');
  });
  it('every library company has a mission and a source link', () => {
    const lib = COMPANIES.filter((c) => !c.links.some((l) => l.label === '_publisher') && c.events !== undefined);
    expect(lib.length).toBeGreaterThan(55);
    for (const c of lib) {
      expect(c.mission, c.slug).not.toBe('');
      expect(c.missionUrl, c.slug).toMatch(/^https:\/\//);
    }
  });
  it('the companies testers flagged have a logo file', () => {
    for (const s of ['amazon', 'scale-ai', 'rivian', 'railway', 'flapping-airplanes', 'fis']) expect(companyBySlug(s)?.logo, s).toMatch(/^\/logos\//);
  });
  it('aliases resolve to the same company', () => {
    expect(companyBySlug('sequoia-capital')?.slug).toBe('sequoia');
  });
  it('the pipeline slug list adds every known company to the source slugs', () => {
    expect(KNOWN).toEqual(COMPANIES.map((c) => c.slug).sort());
    expect(withKnownCompanies(['zeta', 'rivian'], ['rivian', 'alpha'])).toEqual(['alpha', 'rivian', 'zeta']);
  });
});
