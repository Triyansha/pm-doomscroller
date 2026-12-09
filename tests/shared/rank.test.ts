import { describe, expect, it } from 'vitest';
import { blankUserState, type UserEvent, type UserState } from '../../shared/events';
import { insertAfterCurrent, newestFirst, rank, rankReason, skillStats } from '../../shared/rank';
import { weeklyMetrics } from '../../shared/metrics';
import { COMPETENCY_BADGE_AT, BADGES } from '../../shared/rules';

const NOW = new Date('2026-12-07T20:00:00Z');
const TZ = 'America/Los_Angeles';
type S = Parameters<typeof rank>[0][number];
const story = (id: string, subject: string, comp: string, daysOld = 0): S =>
  ({ id, subjects: [subject], competencies: [comp], source: { date: new Date(NOW.getTime() - daysOld * 86_400_000).toISOString() }, slides: [{ id: 'a' }, { id: 'b' }] }) as unknown as S;
const state = (p: Partial<UserState> = {}): UserState => ({ ...blankUserState(), ...p });
const ids = (l: S[]) => l.map((x) => x.id);

describe('rank', () => {
  it('started-unfinished outranks unseen', () => {
    const s = state({ doneSlides: { a: ['x'] }, seenStories: { a: 't' } });
    expect(ids(rank([story('new', 'n', 'pricing'), story('a', 'a', 'pricing')], s, NOW))[0]).toBe('a');
  });

  it('no three consecutive same-subject stories', () => {
    const list = [...'abcdef'].map((x, i) => story(x, i < 4 ? 'acme' : 'beta', 'pricing'));
    const s = state({ affinity: { company: { acme: 9 }, skill: {} } });
    const out = rank(list, s, NOW);
    for (let i = 2; i < out.length; i++) expect(out[i]!.subjects[0] === out[i - 1]!.subjects[0] && out[i]!.subjects[0] === out[i - 2]!.subjects[0]).toBe(false);
    expect(out).toHaveLength(6);
  });

  it("today's story outranks a 60-day-old one with equal affinity", () => {
    const out = rank([story('old', 'x', 'gtm', 60), story('today', 'y', 'gtm', 0)], state(), NOW);
    expect(ids(out)[0]).toBe('today');
  });

  it('thin skill appears at least once in every 5', () => {
    const list = [
      ...Array.from({ length: 14 }, (_, i) => story(`p${i}`, `co${i}`, 'pricing', i % 3)),
      ...Array.from({ length: 3 }, (_, i) => story(`g${i}`, `gco${i}`, 'gtm', 20)),
    ];
    // pricing is heavily practised, gtm thin
    const s = state({ affinity: { company: {}, skill: { pricing: 30, gtm: 0.1 } }, seenStories: Object.fromEntries(list.map((x) => [x.id, 't'])) });
    const out = rank(list, s, NOW);
    for (let i = 0; i + 5 <= 15; i++) expect(out.slice(i, i + 5).some((x) => x.competencies[0] === 'gtm'), `window ${i}`).toBe(true);
  });

  it('a low call-it accuracy makes a skill thin', () => {
    const list = [story('p', 'a', 'pricing'), story('g', 'b', 'gtm')];
    const calls = Object.fromEntries([1, 2, 3].map((i) => [`g#c${i}`, { pick: 0, correct: false }]));
    expect(skillStats(list, { finished: {}, calls }).gtm).toMatchObject({ answered: 3, correct: 0, accuracy: 0 });
    expect(rankReason(state({ calls, affinity: { company: {}, skill: { gtm: 9, pricing: 9 } } }), list)).toMatch(/go-to-market calls/);
  });
});

describe('insertAfterCurrent', () => {
  it('puts later stories right after the current one and never reshuffles the rest', () => {
    const order = ['a', 'b', 'c', 'd'].map((x) => story(x, x, 'gtm'));
    const out = insertAfterCurrent(order, 'b', [story('n1', 'n', 'gtm'), story('c', 'c', 'gtm')], state(), NOW);
    expect(ids(out)).toEqual(['a', 'b', 'n1', 'c', 'd']);
    expect(ids(insertAfterCurrent(order, 'pdf', [story('y', 'y', 'gtm')], state(), NOW))).toEqual(['y', 'a', 'b', 'c', 'd']);
    expect(ids(insertAfterCurrent(order, null, [story('z', 'z', 'gtm')], state(), NOW))).toEqual(['a', 'b', 'c', 'd', 'z']);
  });
});

describe('rankReason', () => {
  it('names the thin skill, and says so when there is nothing yet', () => {
    expect(rankReason(state())).toMatch(/newest/);
    expect(rankReason(state({ affinity: { company: {}, skill: { pricing: 0.2, strategy: 9, gtm: 9, 'product-sense': 9, metrics: 9, execution: 9, technical: 9, 'ai-product': 9, estimation: 9, leadership: 9, critique: 9 } } }))).toBe(
      "You've done little pricing lately, so expect more of it",
    );
  });
});

describe('badges', () => {
  it('grow a competency badge at 5 finished cases', () => {
    expect(COMPETENCY_BADGE_AT).toBe(5);
    expect(BADGES['comp-pricing']).toBe('Pricing: 5 cases');
  });
});

describe('weeklyMetrics', () => {
  let n = 0;
  const ev = (type: UserEvent['type'], ts: string, rest: Partial<UserEvent> = {}): UserEvent => ({ id: `e${++n}`, deviceId: 'A', ts, type, ...rest });
  const stories = [{ id: 'S', subjects: ['x'], competencies: ['pricing' as const], slides: [{ id: 's1' }, { id: 's2' }] }] as Parameters<typeof weeklyMetrics>[3];
  const d = (day: string, hhmm = '18:00') => `2026-12-${day}T${hhmm}:00Z`;

  it('weeklyMetrics counts return days from slide_done', () => {
    const m = weeklyMetrics(
      [
        ev('slide_done', d('05'), { storyId: 'S', slideId: 's1' }),
        ev('slide_done', d('05', '18:02'), { storyId: 'S', slideId: 's2' }),
        ev('slide_done', d('07'), { storyId: 'S', slideId: 's1' }),
        ev('dwell', d('06'), { payload: { ms: 60_000 } }), // not a return day
        ev('slide_done', '2026-11-20T18:00:00Z', { storyId: 'S', slideId: 's1' }), // outside the week
      ],
      NOW,
      TZ,
      stories,
    );
    expect(m.returnDays).toBe(2);
    expect(m.days).toHaveLength(7);
    expect(m.days[6]).toBe('2026-12-07');
    expect(m.timeMs).toBe(60_000);
  });

  it('cases per day, slides per session, self-check pass rate and bookmarks revisited', () => {
    const all = { explain: true, alternative: true, evidence: true, mindChange: true };
    const m = weeklyMetrics(
      [
        ev('slide_done', d('04'), { storyId: 'S', slideId: 's1' }),
        ev('slide_done', d('04', '18:01'), { storyId: 'S', slideId: 's2' }), // finishes S, same session
        ev('slide_done', d('06'), { storyId: 'T', slideId: 'x' }), // a second session
        ev('selfcheck', d('04', '18:03'), { storyId: 'S', payload: all }),
        ev('selfcheck', d('05'), { storyId: 'U', payload: { ...all, evidence: false } }),
        ev('bookmark', d('04', '18:02'), { storyId: 'S', payload: { on: true } }),
        ev('bookmark', d('07', '19:00'), { storyId: 'Q', payload: { on: true } }),
        ev('seen', d('07'), { storyId: 'S' }), // 3 days after saving S: revisited
      ],
      NOW,
      TZ,
      stories,
    );
    expect(m.finishedCases).toBe(1);
    expect(m.casesPerDay).toBe(1);
    expect(m.sessions).toBe(2); // sessions with a slide_done; the lone `seen` on the 7th is not one
    expect(m.slidesPerSession).toBe(1.5);
    // U is not finished, so its self-check counts in neither numerator nor denominator
    expect(m.selfCheck).toEqual({ passed: 1, total: 1, rate: 1 });
    expect(m.bookmarks).toEqual({ made: 2, revisited: 1 });
  });
});

describe('stories are never dropped from the feed (owner, 2026-12-09)', () => {
  it('rank keeps seen, half-read and finished stories', () => {
    const all = [story('a', 'netflix', 'strategy'), story('b', 'figma', 'pricing'), story('c', 'notion', 'growth'), story('d', 'stripe', 'strategy')];
    const s = state({ seenStories: { a: '2026-12-01', b: '2026-12-01' }, doneSlides: { b: ['s1'] }, finished: { c: '2026-12-02' } });
    expect(rank(all, s, new Date('2026-12-09')).map((x) => x.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('a story scrolled past but not finished ranks above a finished one', () => {
    const all = [story('fin', 'netflix', 'strategy'), story('past', 'figma', 'pricing')];
    const s = state({ seenStories: { fin: '2026-12-01', past: '2026-12-01' }, finished: { fin: '2026-12-02' } });
    expect(rank(all, s, new Date('2026-12-09')).map((x) => x.id)).toEqual(['past', 'fin']);
  });
  it('late arrivals never remove existing stories', () => {
    const order = [story('a', 'netflix', 'strategy'), story('b', 'figma', 'pricing')];
    const out = insertAfterCurrent(order, 'a', [story('n', 'notion', 'growth')], state(), new Date('2026-12-09'));
    expect(out.map((x) => x.id)).toEqual(['a', 'n', 'b']);
  });
});

describe('newestFirst (owner, 2026-12-09: the feed is reverse chronological)', () => {
  it('orders by article date, newest first, undated last, ties stable', () => {
    const a = story('a', 'netflix', 'strategy', 30);
    const b = story('b', 'figma', 'pricing', 1);
    const c = story('c', 'notion', 'growth', 1);
    const d = { ...story('d', 'stripe', 'growth'), source: { ...story('d', 'stripe', 'growth').source, date: 'unknown' } };
    expect(newestFirst([a, d, b, c]).map((x) => x.id)).toEqual(['b', 'c', 'a', 'd']);
  });
  it('late arrivals go after the story on screen, newest first among themselves', () => {
    const order = [story('x', 'netflix', 'strategy', 5), story('y', 'figma', 'pricing', 6)];
    const out = insertAfterCurrent(order, 'x', [story('old', 'notion', 'growth', 3), story('new', 'stripe', 'growth', 0)], state(), new Date());
    expect(out.map((v) => v.id)).toEqual(['x', 'new', 'old', 'y']);
  });
});
