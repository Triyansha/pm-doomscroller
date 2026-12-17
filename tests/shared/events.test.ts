import { describe, it, expect } from 'vitest';
import { materialize, localDay, type UserEvent } from '../../shared/events';
import { XP } from '../../shared/rules';

const TZ = 'America/Los_Angeles';
const slides = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}` }));
const STORIES = [
  { id: 'S', subjects: ['acme'], competencies: ['pricing' as const], slides: slides(5) },
  { id: 'T', subjects: ['beta'], competencies: ['gtm' as const], slides: slides(2) },
] as Parameters<typeof materialize>[1]['stories'];
const NOW = new Date('2026-12-07T20:00:00Z');
const opts = (now = NOW) => ({ tz: TZ, now, stories: STORIES });

let n = 0;
function ev(type: UserEvent['type'], ts: string, rest: Partial<UserEvent> = {}): UserEvent {
  return { id: `e${String(++n).padStart(4, '0')}`, deviceId: 'A', ts, type, ...rest };
}
const at = (min: number) => new Date(Date.parse('2026-12-07T18:00:00Z') + min * 60_000).toISOString();

describe('materialize', () => {
  it('materialize merges two offline devices', () => {
    const a: UserEvent[] = [
      ev('bookmark', at(1), { deviceId: 'A', storyId: 'S', payload: { on: true } }),
      ...[1, 2, 3].map((i) => ev('slide_done', at(2 + i), { deviceId: 'A', storyId: 'S', slideId: `s${i}` })),
    ];
    const b: UserEvent[] = [
      ev('bookmark', at(10), { deviceId: 'B', storyId: 'S', payload: { on: false } }),
      ...[3, 4, 5].map((i) => ev('slide_done', at(10 + i), { deviceId: 'B', storyId: 'S', slideId: `s${i}` })),
    ];
    // B's batch arrives first: order of arrival must not matter
    const st = materialize([...b, ...a], opts());
    expect(st.bookmarks).not.toContain('S');
    expect([...st.doneSlides.S].sort()).toEqual(['s1', 's2', 's3', 's4', 's5']);
    // 5 unique (story, slide) pairs, s3 is counted once, plus the finished bonus
    expect(st.xp).toBe(5 * XP.slide + XP.finished);
    expect(st.finished.S).toBe(at(15));
    expect(st.achievements).toContain('first-case');
  });

  it('awards call XP once per (story, slide) from the first call and stance XP once per story', () => {
    const st = materialize(
      [
        ev('call', at(2), { storyId: 'S', slideId: 's2', payload: { pick: 1, correct: false } }),
        ev('call', at(1), { storyId: 'S', slideId: 's2', payload: { pick: 0, correct: true } }),
        ev('stance', at(3), { storyId: 'S', payload: { stance: 'agree' } }),
        ev('stance', at(4), { storyId: 'S', payload: { stance: 'disagree' } }),
      ],
      opts(),
    );
    expect(st.calls['S#s2']).toEqual({ pick: 0, correct: true });
    expect(st.stances.S).toBe('disagree');
    expect(st.xp).toBe(XP.callRight + XP.stance);
  });

  it('position is last-writer-wins by ts, not arrival order', () => {
    const later = ev('position', at(5), { deviceId: 'B', storyId: 'T', payload: { slide: 1 } });
    const earlier = ev('position', at(1), { deviceId: 'A', storyId: 'S', payload: { slide: 3 } });
    expect(materialize([later, earlier], opts()).position).toEqual({ story: 'T', slide: 1 });
    expect(materialize([earlier, later], opts()).position).toEqual({ story: 'T', slide: 1 });
  });

  it('replaying the same events twice gives identical state', () => {
    const events: UserEvent[] = [
      ev('seen', at(0), { storyId: 'S' }),
      ...[1, 2, 3, 4, 5].map((i) => ev('slide_done', at(i), { storyId: 'S', slideId: `s${i}`, payload: { idx: i - 1 } })),
      ev('bookmark', at(6), { storyId: 'S', slideId: 's2', payload: { on: true } }),
      ev('call', at(7), { storyId: 'T', slideId: 's1', payload: { pick: 2, correct: true } }),
      ev('stance', at(8), { storyId: 'T', payload: { stance: 'disagree' } }),
      ev('dwell', at(9), { storyId: 'S', payload: { ms: 30_000 } }),
      ev('position', at(10), { storyId: 'T', payload: { slide: 0 } }),
      // same ts, different ids: the id breaks the tie
      ev('position', at(10), { storyId: 'S', payload: { slide: 4 } }),
    ];
    const once = materialize(events, opts());
    expect(materialize(events, opts())).toEqual(once);
    // a sync that delivers every event twice is the same history
    expect(materialize([...events, ...events], opts())).toEqual(once);
    const shuffled = [...events].reverse();
    shuffled.push(shuffled.splice(3, 1)[0]);
    expect(materialize(shuffled, opts())).toEqual(once);
    expect(once.position).toEqual({ story: 'S', slide: 4 });
    expect(once.lastEventTs).toBe(at(10));
  });

  it('dwell events sum into time.byDay on the LA date and count sessions split at gaps ≥ 10 min', () => {
    // 2026-12-07 18:00Z is 10:00 in Los Angeles (PST, UTC-8)
    const st = materialize(
      [
        ev('dwell', at(0), { payload: { ms: 60_000 } }), // 10:00-10:01
        ev('dwell', at(5), { payload: { ms: 60_000 } }), // gap 4 min: same session
        ev('dwell', at(15), { payload: { ms: 120_000 } }), // gap 9 min after 10:06: same session
        ev('dwell', at(27), { payload: { ms: 60_000 } }), // gap exactly 10 min after 10:17: new session
        // 2026-12-08 05:00Z is 21:00 on 12-07 in LA, not 12-08
        ev('dwell', '2026-12-08T05:00:00.000Z', { payload: { ms: 45_000 } }),
        ev('dwell', at(40), { payload: { ms: 'junk' } }), // ignored
      ],
      opts(),
    );
    expect(st.time.byDay).toEqual({ '2026-12-07': 60_000 + 60_000 + 120_000 + 60_000 + 45_000 });
    expect(st.time.totalMs).toBe(345_000);
    expect(st.time.sessions).toBe(3);
  });

  it('dwell events sum into time.byDay: a dwell straddling LA midnight counts on the day of its ts', () => {
    // 2026-12-08T07:55Z is 23:55 on 12-07 in LA; this dwell runs 10 minutes, past midnight.
    // Choice: the whole dwell is attributed to the LA day of its ts (when it started), not split.
    const st = materialize(
      [
        ev('dwell', '2026-12-08T07:55:00.000Z', { payload: { ms: 600_000 } }),
        ev('dwell', '2026-12-08T08:05:00.000Z', { payload: { ms: 60_000 } }), // 00:05 on 12-08
      ],
      opts(new Date('2026-12-08T09:00:00Z')),
    );
    expect(st.time.byDay).toEqual({ '2026-12-07': 600_000, '2026-12-08': 60_000 });
    expect(st.time.sessions).toBe(1);
  });

  it('bookmark affinity accrues once per story: on/off/on/off/on gives +1 exactly', () => {
    const now = new Date(at(10)); // decay over minutes is below the 4 dp rounding
    const st = materialize(
      [true, false, true, false, true].map((on, i) => ev('bookmark', at(i), { storyId: 'S', payload: { on } })),
      opts(now),
    );
    expect(st.bookmarks).toEqual(['S']);
    expect(st.affinity.company.acme).toBeCloseTo(1, 3);
    expect(st.affinity.skill.pricing).toBeCloseTo(1, 3);
  });

  it('bookmark affinity accrues once per story: story plus two slide bookmarks gives +1', () => {
    const now = new Date(at(10));
    const st = materialize(
      [
        ev('bookmark', at(0), { storyId: 'S', payload: { on: true } }),
        ev('bookmark', at(1), { storyId: 'S', slideId: 's1', payload: { on: true } }),
        ev('bookmark', at(2), { storyId: 'S', slideId: 's2', payload: { on: true } }),
      ],
      opts(now),
    );
    expect(st.bookmarks).toEqual(['S#s2', 'S#s1', 'S']);
    expect(st.affinity.company.acme).toBeCloseTo(1, 3);
    expect(st.affinity.skill.pricing).toBeCloseTo(1, 3);
  });

  it('affinity halves after 30 days', () => {
    const events = [ev('slide_done', at(0), { storyId: 'S', slideId: 's1' }), ev('bookmark', at(1), { storyId: 'S', payload: { on: true } })];
    const fresh = materialize(events, opts());
    const old = materialize(events, opts(new Date(NOW.getTime() + 30 * 86_400_000)));
    expect(fresh.affinity.company.acme).toBeCloseTo(1.2, 2);
    expect(fresh.affinity.skill.pricing).toBeCloseTo(1.2, 2);
    expect(old.affinity.company.acme / fresh.affinity.company.acme).toBeCloseTo(0.5, 3);
    expect(old.affinity.skill.pricing / fresh.affinity.skill.pricing).toBeCloseTo(0.5, 3);
  });

  it('streak counts LA days with a finished case and reports the rest day it used', () => {
    // four one-slide stories, each finished on its own LA day; 12-05 is missed
    const many = Array.from({ length: 4 }, (_, i) => ({ id: `F${i}`, subjects: [], competencies: [], slides: [{ id: 'x' }] }));
    const stories = [...STORIES, ...many] as Parameters<typeof materialize>[1]['stories'];
    const days = ['2026-12-07T20:00:00Z', '2026-12-06T20:00:00Z', '2026-12-04T20:00:00Z', '2026-12-03T20:00:00Z'];
    const events = days.map((d, i) => ev('slide_done', d, { storyId: `F${i}`, slideId: 'x' }));
    const st = materialize(events, { tz: TZ, now: NOW, stories });
    expect(st.streak).toBe(4);
    expect(st.restDaysUsed).toEqual(['2026-12-05']);
    expect(localDay('2026-12-08T05:00:00Z', TZ)).toBe('2026-12-07');
  });
  it('materialize from a base state plus newer events equals materialize of the whole log', () => {
    // the client applies its unsent outbox on top of the last server state
    const older: UserEvent[] = [
      ev('bookmark', at(1), { storyId: 'S', payload: { on: true } }),
      ...[1, 2, 3, 4].map((i) => ev('slide_done', at(1 + i), { storyId: 'S', slideId: `s${i}` })),
      ev('call', at(6), { storyId: 'T', slideId: 's1', payload: { pick: 0, correct: true } }),
      ev('stance', at(7), { storyId: 'T', payload: { stance: 'disagree' } }),
      ev('dwell', at(8), { payload: { ms: 60_000 } }),
      ev('slide_done', at(9), { storyId: 'T', slideId: 's1' }),
      ev('slide_done', at(10), { storyId: 'T', slideId: 's2' }),
    ];
    const newer: UserEvent[] = [
      ev('slide_done', at(30), { storyId: 'S', slideId: 's5', payload: { idx: 4 } }),
      ev('slide_done', at(31), { storyId: 'S', slideId: 's2' }),
      ev('call', at(32), { storyId: 'T', slideId: 's1', payload: { pick: 1, correct: false } }),
      ev('call', at(33), { storyId: 'S', slideId: 's3', payload: { pick: 1, correct: true } }),
      ev('bookmark', at(34), { storyId: 'T', payload: { on: true } }),
      ev('bookmark', at(35), { storyId: 'S', payload: { on: false } }),
      ev('position', at(36), { storyId: 'S', payload: { slide: 4 } }),
      ev('dwell', at(37), { payload: { ms: 30_000 } }),
    ];
    const base = materialize(older, opts());
    const whole = materialize([...older, ...newer], opts());
    const rebased = materialize(newer, { ...opts(), base });
    expect(rebased).toEqual(whole);
    // the base is not mutated
    expect(base).toEqual(materialize(older, opts()));
    expect(materialize([], { ...opts(), base })).toEqual(base);
  });

  it('selfcheck keeps the latest submission per story and ignores malformed payloads', () => {
    const full = (b: boolean) => ({ explain: b, alternative: b, evidence: b, mindChange: b });
    const st = materialize(
      [
        ev('selfcheck', at(1), { storyId: 'S', payload: full(false) }),
        ev('selfcheck', at(2), { storyId: 'S', payload: full(true) }),
        ev('selfcheck', at(3), { storyId: 'T', payload: { explain: true } }),
        ev('selfcheck', at(4), { payload: full(true) }),
      ],
      opts(),
    );
    expect(Object.keys(st.selfchecks)).toEqual(['S']);
    expect(st.selfchecks.S).toEqual({ ...full(true), ts: at(2) });
  });
});

describe('a final round added later never takes a finish away (2026-12-12)', () => {
  it('counts a story finished when every slide but the trailing callits is done, and keeps the streak day', () => {
    const grown = [
      { id: 'G', subjects: ['acme'], competencies: ['pricing' as const], slides: [{ id: 'g1', kind: 'text' }, { id: 'g2', kind: 'callit' }, { id: 'g3', kind: 'text' }, { id: 'f1', kind: 'callit' }, { id: 'f2', kind: 'callit' }, { id: 'op', kind: 'opinion' }] },
    ] as Parameters<typeof materialize>[1]['stories'];
    const done = ['g1', 'g2', 'g3', 'op'].map((s, i) => ev('slide_done', at(i), { storyId: 'G', slideId: s }));
    const st = materialize(done, { tz: TZ, now: NOW, stories: grown });
    expect(Object.keys(st.finished)).toEqual(['G']);
    expect(st.streak).toBe(1);
    // the body callit (g2) is still required
    const skipped = materialize(done.filter((e) => e.slideId !== 'g2'), { tz: TZ, now: NOW, stories: grown });
    expect(skipped.finished).toEqual({});
  });
});

describe('short versions (owner, 2026-12-16)', () => {
  it('finishing the short version finishes the story', () => {
    const stories = [{ id: 'L', subjects: [], competencies: ['pricing' as const], slides: slides(6), short: [{ id: 's-a' }, { id: 's-b' }] }] as Parameters<typeof materialize>[1]['stories'];
    const evs = ['s-a', 's-b'].map((id, i) => ev('slide_done', at(30 + i), { storyId: 'L', slideId: id }));
    const st = materialize(evs, { tz: TZ, now: NOW, stories });
    expect(st.finished.L).toBe(at(31));
  });
});
