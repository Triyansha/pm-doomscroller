import { describe, it, expect } from 'vitest';
import { xpFor, streakOf, restDaysFor, LEVELS, levelOf, BADGES, XP } from '../../shared/rules';
import type { UserEvent } from '../../shared/events';

const e = (type: UserEvent['type'], payload?: Record<string, unknown>): UserEvent => ({ id: 'x', deviceId: 'A', ts: '2026-12-07T00:00:00Z', type, payload });

describe('rules', () => {
  it('xpFor is the award table', () => {
    expect(xpFor(e('slide_done'))).toBe(2);
    expect(xpFor(e('call', { correct: true }))).toBe(15);
    expect(xpFor(e('call', { correct: false }))).toBe(5);
    expect(xpFor(e('stance', { stance: 'agree' }))).toBe(10);
    expect(xpFor(e('dwell', { ms: 1000 }))).toBe(0);
    expect(xpFor(e('bookmark', { on: true }))).toBe(0);
    expect(XP.finished).toBe(40);
  });

  it('streak survives one missed day per 7 and breaks on the second', () => {
    const today = '2026-12-07';
    const week = ['2026-12-07', '2026-12-06', '2026-12-04', '2026-12-03'];
    // 12-05 missed: one rest day bridges it
    expect(streakOf(week, ['2026-12-05'], today)).toBe(4);
    expect(restDaysFor(week, today)).toEqual(['2026-12-05']);
    // without a rest day it is a plain run of consecutive days (the prototype's behaviour)
    expect(streakOf(week, [], today)).toBe(2);
    // 12-05 and 12-02 missed within the same 7 days: breaks at the second
    const twice = [...week, '2026-12-01'];
    expect(streakOf(twice, ['2026-12-05', '2026-12-02'], today)).toBe(4);
    expect(restDaysFor(twice, today)).toEqual(['2026-12-05']);
    // two missed days a full week apart: both bridged
    const apart = [...week, '2026-12-02', '2026-12-01', '2026-11-30', '2026-11-29', '2026-11-27'];
    expect(streakOf(apart, ['2026-12-05', '2026-11-28'], today)).toBe(9);
    expect(restDaysFor(apart, today)).toEqual(['2026-11-28', '2026-12-05']);
    // two missed days in a row: breaks, and the unused rest day is not reported
    expect(streakOf(['2026-12-07', '2026-12-04'], ['2026-12-06', '2026-12-05'], today)).toBe(1);
    expect(restDaysFor(['2026-12-07', '2026-12-04'], today)).toEqual([]);
    // today not done yet: the streak still stands on yesterday
    expect(streakOf(['2026-12-06', '2026-12-05'], [], today)).toBe(2);
    // today open and yesterday missed: a rest day on yesterday keeps the older run
    expect(streakOf(['2026-12-05', '2026-12-04'], ['2026-12-06'], today)).toBe(2);
    expect(restDaysFor(['2026-12-05', '2026-12-04'], today)).toEqual(['2026-12-06']);
    expect(streakOf([], [], today)).toBe(0);
  });

  it('LEVELS and levelOf match the prototype', () => {
    expect(LEVELS.map((l) => [l.name, l.xp])).toEqual([
      ['Lurker', 0],
      ['Note-taker', 120],
      ['Analyst', 350],
      ['Debater', 700],
      ['Strategist', 1200],
      ['Decision-maker', 2000],
    ]);
    expect(levelOf(130).name).toBe('Note-taker');
    expect(levelOf(5000).pct).toBe(1);
  });

  it('BADGES are the prototype six plus one per competency at 5', () => {
    for (const k of ['first-case', 'three-cases', 'long-haul', 'collector', 'oracle', 'contrarian']) expect(BADGES[k]).toBeTruthy();
    expect(BADGES['comp-pricing']).toBeTruthy();
    expect(Object.keys(BADGES).length).toBe(6 + 11);
  });
});

describe('streak from finished cases', () => {
  it('streak counts a day with exactly one finished case', async () => {
    const { materialize } = await import('../../shared/events');
    const story = { id: 'S', subjects: [], competencies: [], slides: [{ id: 'a' }, { id: 'b' }] } as unknown as Parameters<typeof materialize>[1]['stories'][number];
    const ev = (id: string, ts: string, slideId: string): UserEvent => ({ id, deviceId: 'A', ts, type: 'slide_done', storyId: 'S', slideId });
    const st = materialize([ev('1', '2026-12-07T18:00:00Z', 'a'), ev('2', '2026-12-07T18:01:00Z', 'b')], { tz: 'America/Los_Angeles', now: new Date('2026-12-07T20:00:00Z'), stories: [story] });
    expect(Object.keys(st.finished)).toEqual(['S']);
    expect(st.streak).toBe(1);
    // slides without a finished case do not make a streak day
    const half = materialize([ev('1', '2026-12-07T18:00:00Z', 'a')], { tz: 'America/Los_Angeles', now: new Date('2026-12-07T20:00:00Z'), stories: [story] });
    expect(half.streak).toBe(0);
  });
});
