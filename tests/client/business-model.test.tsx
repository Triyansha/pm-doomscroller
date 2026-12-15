// @vitest-environment jsdom
// The business-model section on company pages (plan 2026-12-12, Tasks 3 and 4).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BusinessModel, layoutDiagram, sectionInView, shareText, type StoryLinkProps } from '../../prototype/src/components/BusinessModel';
import { CompanyPage } from '../../prototype/src/components/CompanyPage';
import { FeedbackSheet } from '../../prototype/src/components/Feedback';
import { StoreProvider } from '../../prototype/src/store';
import amazonFixture from '../fixtures/business/amazon.json';
import exaFixture from '../fixtures/business/exa.json';
import { clearOutbox } from '../../prototype/src/sync';
import { STORIES } from '../../prototype/src/data/stories/index.eager';
import { BusinessModelSchema, type BusinessModel as Model } from '../../shared/business';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// fixed fixtures, so regenerating library/business never changes what these tests see
const amazon = amazonFixture as unknown as Model;
const exa = exaFixture as unknown as Model;
// the company page reads the bundled models; give it the fixtures, not whatever was last generated
vi.mock('../../prototype/src/data/business.generated', async (orig) => ({
  ...(await orig<typeof import('../../prototype/src/data/business.generated')>()),
  BUSINESS: { amazon: (await import('../fixtures/business/amazon.json')).default, exa: (await import('../fixtures/business/exa.json')).default },
}));
const stories = STORIES as unknown as Story[];

beforeEach(() => {
  localStorage.clear();
  clearOutbox();
  vi.stubGlobal('open', vi.fn());
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); })); // the bundled data must render without the API
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const mount = async (node: React.ReactNode) => {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(node));
  await act(async () => {});
  return el;
};
const none: StoryLinkProps = { count: () => 0, onSee: () => {} };
const page = (slug: string) =>
  mount(
    <StoreProvider stories={stories}>
      <CompanyPage slug={slug} stories={stories} onClose={() => {}} onOpenStory={() => {}} />
    </StoreProvider>,
  );

describe('BusinessModel', () => {
  it('opens with the header and the explainer, before any number', async () => {
    const el = await mount(<BusinessModel model={amazon} links={none} />);
    const secs = [...el.querySelectorAll<HTMLElement>('[data-sec]')].map((s) => s.dataset.sec);
    expect(secs.slice(0, 3)).toEqual(['Explainer', 'Explainer', 'Where the money comes from']);
    expect(el.querySelector('h1')!.textContent).toBe('Amazon');
    // the tagline is the company's mission, linked to its source; the freshness note follows it
    const mission = el.querySelector('.bm-head .bm-mission')!;
    expect(mission.textContent).toBe("Amazon's mission is to be Earth's most customer-centric company.");
    expect(mission.querySelector('a')!.getAttribute('href')).toBe('https://www.aboutamazon.com/about-us');
    expect(el.querySelector('.bm-head .bm-sub')!.textContent).toBe('Public. Updated after Q3 2026 results.');
    const explain = el.querySelector('.bm-explain')!;
    const firstRow = el.querySelector('.bm-row')!;
    expect(explain.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el.querySelector('.bm-how p')!.textContent).toBe(amazon.how);
    expect(el.querySelector('.bm-pill')).toBeNull();
  });

  it('shows only the top rows on the first screen and folds the rest as "~X% together"', async () => {
    const el = await mount(<BusinessModel model={amazon} links={none} />);
    const firstScreen = el.querySelector('section[data-sec="Where the money comes from"] > .bm-rows')!;
    expect([...firstScreen.querySelectorAll(':scope > .bm-row .bm-row-name')].map((n) => n.textContent)).toEqual(['Online stores', 'Seller services', 'AWS', 'Advertising']);
    const fold = el.querySelector<HTMLDetailsElement>('section[data-sec="Where the money comes from"] > details.bm-fold')!;
    expect(fold.open).toBe(false);
    expect(fold.querySelector('summary')!.textContent).toContain('3 smaller lines');
    expect(fold.querySelector('.bm-fold-c')!.textContent).toBe('~11% together');
    expect(fold.querySelectorAll('.bm-row')).toHaveLength(3);
    // every fold and row starts closed; bars are drawn to scale against 100%
    expect(el.querySelectorAll('details[open]')).toHaveLength(0);
    expect(el.querySelector<HTMLElement>('.bm-row-bar i')!.style.width).toBe('38%');
    expect(el.querySelector('.bm-row-sh')!.textContent).toBe('~38%');
  });

  it('folds the quarter to its first change, and draws the money map from data', async () => {
    const el = await mount(<BusinessModel model={amazon} links={none} />);
    const qc = el.querySelector<HTMLDetailsElement>('.bm-qc')!;
    expect(qc.open).toBe(false);
    expect(qc.querySelector('.bm-qc-c')!.textContent).toBe('5 changes');
    expect(qc.querySelector('.bm-qc-lead')!.textContent).toContain('AWS is now ~23% of sales');
    expect(qc.querySelectorAll('li')).toHaveLength(5);
    const svg = el.querySelector('.bm-map-svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toContain('Devices, sold near cost');
    expect(svg.querySelectorAll('rect.box')).toHaveLength(4);
    expect(svg.querySelectorAll('path.edge')).toHaveLength(4);
    const groups = [...el.querySelectorAll('.bm-mg .bm-mg-name')].map((n) => n.firstChild!.textContent);
    expect(groups.at(-1)).toBe('Shut down'); // the shut-down group comes last
    expect(el.querySelector('.bm-mg.shutg .bm-it')!.classList.contains('x')).toBe(true);
    expect(el.querySelector('.bm-mg')!.textContent).toContain('feeds Prime, shopping, ads');
  });

  it('bets say why we call them bets, and a line with no stories says so instead of linking', async () => {
    const el = await mount(<BusinessModel model={amazon} links={none} />);
    const bets = el.querySelector('section[data-sec="Early bets"]')!;
    expect(bets.querySelectorAll('.bm-row')).toHaveLength(4);
    expect(bets.querySelector('.bm-bet-why')!.textContent).toBe('Why we call it a bet. No paying customers yet, and the network is still being launched.');
    expect(el.querySelectorAll('.bm-slink.none').length).toBeGreaterThan(0);
    expect(el.querySelector('.bm-slink.none')!.tagName).toBe('SPAN');
    expect(el.querySelector('button.bm-slink')).toBeNull();
    expect(el.querySelector('.bm-slink.none')!.textContent).toBe('No stories yet');
  });

  it('lists the sources in a fold, with the as-of note', async () => {
    const el = await mount(<BusinessModel model={amazon} links={none} />);
    const src = el.querySelector('section[data-sec="Sources"] details')!;
    expect(src.querySelector('summary')!.textContent).toContain('17 sources');
    expect(src.querySelectorAll('.bm-srcl a')).toHaveLength(17);
    expect(src.querySelector('a')!.getAttribute('rel')).toContain('noopener');
    expect(src.querySelector('.bm-note')!.textContent).toContain('Checked Dec 12, 2026');
  });

  it('a private company shows tagged numbers and list prices, never shares', async () => {
    const el = await mount(<BusinessModel model={exa} links={none} />);
    expect(el.querySelector('.bm-pill')!.textContent).toBe('Private, no audited numbers');
    const nums = el.querySelector('section[data-sec="Key numbers"]')!;
    expect([...nums.querySelectorAll(':scope > .bm-stats .bm-tag')].map((t) => t.textContent)).toEqual(['Investor', 'Company', 'Company']);
    expect(nums.textContent).toContain('What the tags mean');
    expect(nums.textContent).toContain('Not published');
    expect(el.querySelectorAll('.bm-row-bar')).toHaveLength(0);
    expect(el.querySelector('.bm-row-sh')!.textContent).toBe('$4 to $7per 1k requests');
    expect(el.querySelector('section[data-sec="Where the money comes from"]')!.textContent).not.toMatch(/\d+%/);
    expect(el.querySelector('.bm-fold-c')!.textContent).toBe('3 parts'); // the numbers in full: the chart, Funding, Who pays
    expect(el.textContent).not.toContain('together');
    expect(el.querySelector('section[data-sec="Where the money comes from"] summary .bm-fold-t')!.textContent).toContain('2 more products');
    expect(el.querySelector('.bm-chart')!.getAttribute('aria-label')).toContain('Sacra estimates');
    expect(el.querySelectorAll('.bm-chart circle.dot.est')).toHaveLength(4);
    expect(el.querySelectorAll('.bm-chart path.tri')).toHaveLength(1);
  });

  it('a private company with almost nothing published renders cleanly: "not published" and no empty bars', async () => {
    const bare = BusinessModelSchema.parse({
      ...exa,
      rows: [{ id: 'api', name: 'An API with a long product name that must wrap on phones', text: 'Search for agents.', src: [0] }],
      numbers: { stats: [{ value: 'Revenue', note: 'Not disclosed' }] },
      map: { sub: '', groups: [] },
      bets: { sub: 'our call', items: [] },
    });
    const el = await mount(<BusinessModel model={bare} links={none} />);
    expect(el.querySelector('.bm-row-sh')!.textContent).toBe('Not published');
    expect(el.querySelector('.bm-stat .bm-tag')!.textContent).toBe('Not published');
    expect(el.querySelectorAll('.bm-row-bar, section[data-sec="Money map"], section[data-sec="Early bets"]')).toHaveLength(0);
  });

  it('keeps share text honest at the edges', () => {
    expect([0, 0.4, 3.3, 66.6].map(shareText)).toEqual(['0%', '<1%', '~3%', '~67%']);
  });

  it('lays a diagram out inside its box, edges between existing nodes', () => {
    const { W, H, at, edges } = layoutDiagram(amazon.map.diagram!);
    for (const p of at.values()) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(W + 0.01);
      expect(p.y + p.h).toBeLessThanOrEqual(H);
    }
    expect(edges.find((e) => e.from === 'prime' && e.to === 'ads')!.d).toMatch(/^M\S+ \S+ L/); // same column: a short vertical arrow
  });
});

describe('CompanyPage with a business model', () => {
  it('a company without data looks exactly as before', async () => {
    const el = await page('netflix');
    expect(el.querySelector('.bm')).toBeNull();
    expect(el.querySelector('.cpage-hero h1')!.textContent).toBe('Netflix');
    expect(el.querySelector('[data-sec]')).toBeNull();
  });

  it('opens with the model, then the stories', async () => {
    const el = await page('amazon');
    expect(el.querySelector('.bm h1')!.textContent).toBe('Amazon');
    expect(el.querySelector('.cpage-hero')).toBeNull();
    const stories = el.querySelector('section.cpage-stories')!;
    expect(stories.getAttribute('data-sec')).toBe('Stories');
    expect(el.querySelector('.bm')!.compareDocumentPosition(stories) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el.querySelector('.spine')).not.toBeNull();
  });

  it('"See N stories" filters the timeline to that line, says so, and Show all clears it', async () => {
    const el = await page('exa');
    const all = el.querySelectorAll('.sp-node').length;
    expect(all).toBeGreaterThan(2); // stories plus the library's decisions and coverage
    const see = el.querySelector<HTMLButtonElement>('button.bm-slink')!;
    expect(see.textContent).toBe('See 2 stories');
    expect(see.getAttribute('aria-label')).toBe('See 2 stories about Search API');
    await act(async () => see.click());
    expect(el.querySelector('.cpage-filter')!.textContent).toContain('Showing 2 stories about Search API');
    const titles = [...el.querySelectorAll('.sp-node strong')].map((n) => n.textContent);
    expect(titles.sort()).toEqual(stories.filter((s) => s.id.startsWith('exa-')).map((s) => s.slides[0]!.h).sort());
    expect(el.querySelector('.bm-row.on .bm-row-name')!.textContent).toBe('Search API');
    expect(document.activeElement).toBe(el.querySelector('section.cpage-stories'));
    await act(async () => el.querySelector<HTMLButtonElement>('.cpage-filter button')!.click());
    expect(el.querySelector('.cpage-filter')).toBeNull();
    expect(el.querySelectorAll('.sp-node')).toHaveLength(all);
    expect(el.querySelector('.bm-row.on')).toBeNull();
  });

  it('a story id the timeline does not have is not counted, so no dead link', async () => {
    const m: Model = { ...exa, rows: exa.rows.map((r, i) => (i === 1 ? { ...r, storyIds: ['gone-1'] } : r)) };
    const el = await mount(<BusinessModel model={m} links={{ count: (ids) => ids.filter((x) => x.startsWith('exa-')).length, onSee: () => {} }} />);
    const rows = [...el.querySelectorAll('.bm-row')];
    expect(rows[0]!.querySelector('.bm-slink')!.textContent).toBe('See 2 stories');
    expect(rows[1]!.querySelector('.bm-slink')!.textContent).toBe('No stories yet');
  });
});

describe('the section in view, for the duckling', () => {
  it('is the last section whose top has passed 35% of the scroller', async () => {
    const el = await page('amazon');
    const scroller = el.querySelector<HTMLElement>('.cpage-scroll')!;
    Object.defineProperty(scroller, 'clientHeight', { value: 800 });
    scroller.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    const tops: Record<string, number> = { Explainer: -900, 'Where the money comes from': -400, 'Latest quarter': 100, 'Money map': 260, 'Early bets': 900, Sources: 1200, Stories: 1400 };
    for (const s of el.querySelectorAll<HTMLElement>('[data-sec]')) s.getBoundingClientRect = () => ({ top: tops[s.dataset.sec!] }) as DOMRect;
    expect(sectionInView(scroller)).toBe('Money map');
    expect(sectionInView(null)).toBeUndefined();
  });

  it('is saved with the note, next to the company', async () => {
    const f = vi.fn(async () => new Response('{"id":"1"}', { status: 201 }));
    vi.stubGlobal('fetch', f);
    const el = await mount(<FeedbackSheet context={{ screen: 'company:amazon', section: 'Money map' }} onClose={() => {}} />);
    expect(el.textContent).toContain('the amazon page, Money map');
    const ta = el.querySelector('textarea')!;
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => {
      set.call(ta, 'too busy');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ text: 'too busy', context: { screen: 'company:amazon', section: 'Money map' } });
  });
});
