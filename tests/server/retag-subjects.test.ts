// Retagging subject-less stories with the company they are about (owner 2026-12-15, logos on every story).
import { beforeEach, describe, expect, it } from 'vitest';
import { stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeTestDb } from '../helpers/db';
import { NO_COMPANY, PUBLISHER_SLUG, RETAG, retag } from '../../tools/retag-subjects';
import { companyBySlug } from '../../prototype/src/data/companies';

let db: Db;
const rows = async () =>
  Object.fromEntries((await db.select({ j: stories.json, s: stories.subjects }).from(stories)).map((r) => {
    const j = r.j as { id: string; subjects: string[]; source: { publisherSlug?: string } };
    return [j.id, { col: r.s, json: j.subjects, pub: j.source.publisherSlug }];
  }));

beforeEach(async () => {
  db = await makeTestDb();
  const s = (id: string, subjects: string[], publisher: string, publisherSlug?: string) => ({
    json: { id, subjects, source: { publisher, ...(publisherSlug ? { publisherSlug } : {}) } } as never, subjects, status: 'published',
  });
  await db.insert(stories).values([
    s('rivian-point-to-point-autonomy', [], 'cnbc.com', 'cnbc'),
    s('slack-http3-probing', [], 'Slack Engineering'),
    s('railway-bare-metal', ['vercel'], 'The Pragmatic Engineer (Gergely Orosz)', 'pragmatic-engineer'),
  ]);
});

describe('retag-subjects', () => {
  it('every slug it uses is a company with a logo, and no story is in both lists', () => {
    for (const slug of [...Object.values(RETAG).flat(), ...Object.values(PUBLISHER_SLUG)]) expect(companyBySlug(slug), slug).toBeTruthy();
    expect(companyBySlug('rivian')?.logo).toBeTruthy();
    expect(Object.keys(RETAG).filter((id) => NO_COMPANY.includes(id))).toEqual([]);
  });
  it('dry run changes nothing; --yes fills empty subjects (column and json) and missing publisher slugs only; undo reverts', async () => {
    expect(await retag(db, { write: false, undo: false }, () => {})).toBe(2);
    expect((await rows())['slack-http3-probing']!.col).toEqual([]);
    const log: string[] = [];
    await retag(db, { write: true, undo: false }, (l) => log.push(l));
    const r = await rows();
    expect(r['rivian-point-to-point-autonomy']).toEqual({ col: ['rivian'], json: ['rivian'], pub: 'cnbc' });
    expect(r['slack-http3-probing']).toEqual({ col: ['slack'], json: ['slack'], pub: 'slack' });
    expect(r['railway-bare-metal']!.col).toEqual(['vercel']); // already had a subject: left alone
    const undo = log.find((l) => l.startsWith('Undo:'))!;
    expect(undo).toContain('--publishers slack-http3-probing');
    await retag(db, { write: true, undo: true, undoPublishers: ['slack-http3-probing'] }, () => {});
    const u = await rows();
    expect(u['slack-http3-probing']).toEqual({ col: [], json: [], pub: undefined });
    expect(u['rivian-point-to-point-autonomy']!.pub).toBe('cnbc');
  });
});
