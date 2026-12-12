// shared/business.ts: the business-model schema (plan 2026-12-12, Task 1).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BusinessModelSchema, splitRows, togetherShare, type BusinessModel } from '../../shared/business';

const load = (slug: string) => JSON.parse(readFileSync(new URL(`../../library/business/${slug}.json`, import.meta.url), 'utf8'));
const amazon = () => load('amazon');
const issues = (m: unknown) => {
  const r = BusinessModelSchema.safeParse(m);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('BusinessModelSchema', () => {
  it('accepts the Amazon and Exa fixtures transcribed from round 3', () => {
    expect(issues(amazon())).toEqual([]);
    expect(issues(load('exa'))).toEqual([]);
  });

  it('rejects a row with no source', () => {
    const m = amazon();
    m.rows[1].src = [];
    expect(issues(m)).toEqual(['rows.1.src: row "Seller services" needs a source']);
    delete m.rows[1].src;
    expect(issues(m).join()).toContain('needs a source');
  });

  it('rejects a share over 100, and shares that add to far more than 100', () => {
    const m = amazon();
    m.rows[0].share = 101;
    expect(issues(m).join()).toContain('rows.0.share');
    const n = amazon();
    n.rows[0].share = 80;
    expect(issues(n).join()).toContain('shares add to');
  });

  it('rejects a source index that does not exist', () => {
    const m = amazon();
    m.rows[0].src = [99];
    expect(issues(m).join()).toContain('source 99 does not exist');
  });

  it('rejects a figure with no source in a map item or a bet, and a bet with no reason', () => {
    const m = amazon();
    delete m.map.groups[0].items[4].src; // Echo Frames, $269.99
    expect(issues(m).join()).toContain('Echo Frames');
    const n = amazon();
    n.bets.items[2].src = []; // Alexa+, $19.99
    expect(issues(n).join()).toContain('Alexa+');
    const o = amazon();
    o.bets.items[0].why = '';
    expect(issues(o).join()).toContain('bets.items.0.why');
  });

  it('keeps public shares and private prices apart, and needs numbers for a private company', () => {
    const exa = load('exa');
    exa.rows[0].share = 40;
    expect(issues(exa).join()).toContain('publishes no shares');
    const exa2 = load('exa');
    delete exa2.numbers;
    expect(issues(exa2).join()).toContain('numbers');
    const m = amazon();
    delete m.rows[0].share;
    expect(issues(m).join()).toContain('needs a share');
  });

  it('rejects a tagged number with no source, but not an untagged "not published" one', () => {
    const exa = load('exa');
    exa.numbers.stats[0].src = [];
    expect(issues(exa).join()).toContain('>$100M ARR');
    expect(load('exa').numbers.full.groups[1].stats[2]).not.toHaveProperty('tag');
  });

  it('rejects a diagram edge to a node that does not exist', () => {
    const m = amazon();
    m.map.diagram.edges.push({ from: 'devices', to: 'nowhere' });
    expect(issues(m).join()).toContain('nowhere');
  });
});

describe('splitRows', () => {
  it('shows rows over 5%, at most four, and folds the rest with their share together', () => {
    const m = BusinessModelSchema.parse(amazon());
    const { top, rest } = splitRows(m);
    expect(top.map((r) => r.name)).toEqual(['Online stores', 'Seller services', 'AWS', 'Advertising']);
    expect(rest.map((r) => r.name)).toEqual(['Subscriptions', 'Physical stores', 'Other']);
    expect(togetherShare(rest)).toBe(11);
  });
  it('a private company shows its first three products', () => {
    const m = BusinessModelSchema.parse(load('exa'));
    const { top, rest } = splitRows(m);
    expect(top).toHaveLength(3);
    expect(rest.map((r) => r.name)).toEqual(['Agent', 'Websets']);
  });
  it('shut-down rows always fold, and rounding never breaks the sum', () => {
    const row = (id: string, share: number) => ({ id, name: id.toUpperCase(), share, text: 't', details: [], storyIds: [], src: [0] });
    const rows = [row('a', 66.6), row('b', 28.4), row('c', 3.3), row('d', 3.3), { ...row('e', 0), state: { kind: 'shut' as const, label: 'Shut down 2024' } }] as BusinessModel['rows'];
    const { top, rest } = splitRows({ kind: 'public', rows });
    expect(top.map((r) => r.id)).toEqual(['a', 'b']);
    expect(rest.map((r) => r.id)).toEqual(['c', 'd', 'e']);
    expect(togetherShare(rest)).toBe(7);
  });
});
