import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { makeTimeline, type TimelineNode } from '../../server/routes/company/timeline';
import { items, sources, stories } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';
import { STORIES } from '../../prototype/src/data/stories/index.eager';
import { normalizeUrl } from '../../shared/url';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
let db: Db;
let srcId: string;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'acme', name: 'Acme', kind: 'company', companySlug: 'acme', embedPolicy: 'reader' }).returning();
  srcId = s!.id;
});
afterEach(() => vi.unstubAllEnvs());

const get = async (slug = 'acme', owned = true) => {
  const res = await makeTimeline({ getDb: () => db })(
    new Request(`https://app.test/api/company/${slug}/timeline?slug=${slug}`, { headers: owned ? { cookie } : {} }),
  );
  return { res, nodes: res.status === 200 ? ((await res.json()) as TimelineNode[]) : [] };
};
const item = (o: Partial<typeof items.$inferInsert> & { url: string }) =>
  db.insert(items).values({ sourceId: srcId, kind: 'coverage', companySlugs: ['acme'], title: 't', normalizedUrl: normalizeUrl(o.url)!, ...o });
const story = (o: { id: string; url: string; date: string; subjects?: string[]; mentions?: string[]; publisherSlug?: string; private?: boolean; status?: string }) => {
  const base = STORIES[0] as Story;
  const json = {
    ...base,
    id: o.id,
    subjects: o.subjects ?? ['acme'],
    mentions: o.mentions ?? [],
    ...(o.private ? { private: true } : {}),
    source: { ...base.source, url: o.url, date: o.date, publisherSlug: o.publisherSlug ?? 'other' },
  } as Story;
  return db.insert(stories).values({ json, status: o.status ?? 'published', publishedAt: new Date(o.date) });
};

describe('GET /api/company/:slug/timeline', () => {
  it('rejects a request without the owner cookie', async () => {
    expect((await get('acme', false)).res.status).toBe(401);
  });

  it('story replaces its own coverage node', async () => {
    await item({ url: 'https://www.news.test/post/?utm_source=x', title: 'Coverage of it', publishedAt: new Date('2026-05-01') });
    await item({ url: 'https://other.test/a', title: 'Other', publishedAt: new Date('2026-06-01') });
    await story({ id: 'acme-story', url: 'https://news.test/post', date: '2026-05-02' });
    const { nodes } = await get();
    expect(nodes.filter((n) => n.kind === 'story')).toHaveLength(1);
    expect(nodes.find((n) => n.kind === 'coverage' && n.title === 'Coverage of it')).toBeUndefined();
    expect(nodes.map((n) => n.kind)).toEqual(['story', 'coverage']);
    expect(nodes[0]!.storyId).toBe('acme-story');
  });

  it('undated items sort last, dated oldest first', async () => {
    await item({ url: 'https://a.test/1', title: 'undated' });
    await item({ url: 'https://a.test/2', title: 'late', publishedAt: new Date('2026-09-01') });
    await item({ url: 'https://a.test/3', title: 'early', kind: 'decision', publishedAt: new Date('2026-01-01') });
    const { nodes } = await get();
    expect(nodes.map((n) => n.title)).toEqual(['early', 'late', 'undated']);
    expect(nodes[0]!.date).toBe('2026-01-01');
    expect(nodes[2]!.date).toBeNull();
  });

  it('drops duplicate, near_duplicate, skipped items and other companies', async () => {
    await item({ url: 'https://a.test/d', status: 'duplicate' });
    await item({ url: 'https://a.test/n', status: 'near_duplicate' });
    await item({ url: 'https://a.test/s', status: 'skipped' });
    await item({ url: 'https://a.test/x', companySlugs: ['zed'] });
    await item({ url: 'https://a.test/ok', status: 'new', kind: 'article' });
    const { nodes } = await get();
    expect(nodes.map((n) => n.url)).toEqual(['https://a.test/ok']);
    expect(nodes[0]).toMatchObject({ kind: 'article', publisher: 'Acme', embedPolicy: 'reader' });
  });

  it('private PDF stories appear only for their subject and only to the owner', async () => {
    await story({ id: 'pdf-subj', url: '/api/pdf/aaa/file', date: '2026-03-01', private: true });
    await story({ id: 'pdf-ment', url: '/api/pdf/bbb/file', date: '2026-03-02', private: true, subjects: ['zed'], mentions: ['acme'] });
    await story({ id: 'pub-ment', url: 'https://m.test/a', date: '2026-03-03', subjects: ['zed'], mentions: ['acme'] });
    await story({ id: 'draft', url: 'https://m.test/b', date: '2026-03-04', status: 'draft' });
    expect((await get('acme', false)).res.status).toBe(401);
    const { nodes } = await get();
    expect(nodes.map((n) => n.storyId)).toEqual(['pdf-subj', 'pub-ment']);
  });
});
