import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { makeReader } from '../../server/routes/reader';
import { items, sources } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';
import type { Db } from '../../server/db/client';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const NOW = new Date('2026-12-08T00:00:00Z');
const FUTURE = new Date('2027-01-01T00:00:00Z');

let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

const reader = (qs: string, owned = true) =>
  makeReader({ getDb: () => db, now: () => NOW })(new Request(`https://app.test/api/reader?${qs}`, { headers: owned ? { cookie } : {} }));

let n = 0;
async function add(src: Partial<typeof sources.$inferInsert> = {}, it: Partial<typeof items.$inferInsert> = {}) {
  n++;
  const [s] = await db
    .insert(sources)
    .values({ slug: `s${n}`, name: 'Acme Blog', kind: 'company', homepageUrl: 'https://acme.test', feedUrl: `https://acme.test/rss${n}.xml`, domain: 'acme.test', embedPolicy: 'reader', imageReuse: 'no', ...src })
    .returning();
  const url = (it.url as string | undefined) ?? `https://acme.test/post-${n}`;
  const [i] = await db
    .insert(items)
    .values({ sourceId: s!.id, kind: 'article', url, normalizedUrl: url, title: 'Post', author: 'Ann', publishedAt: new Date('2026-11-20T00:00:00Z'), text: 'Hello world.\n\nSecond para.', textExpiresAt: FUTURE, extractMode: 'page', ...it })
    .returning();
  return i!;
}

describe('GET /api/reader', () => {
  it('requires the owner cookie', async () => {
    const i = await add();
    expect((await reader(`item=${i.id}`, false)).status).toBe(401);
  });

  it('returns the item as sanitised html with no-store', async () => {
    const i = await add();
    const res = await reader(`item=${i.id}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const b = await res.json();
    expect(b).toMatchObject({ title: 'Post', author: 'Ann', publisher: 'Acme Blog', canonical: i.url });
    expect(b.date).toBe('2026-11-20T00:00:00.000Z');
    expect(b.html).toContain('<p>Hello world.</p>');
    expect(b.paywall).toBeUndefined();
  });

  it('reader strips scripts and event handlers', async () => {
    const evil = '<p onclick="x()">Hi <a href="https://e.test" onmouseover="y()">link</a></p><script>alert(1)</script><iframe src="https://e.test"></iframe><form action="/x"><input></form><style>p{}</style><img src="https://e.test/a.png" onerror="z()">';
    const i = await add({}, { text: evil });
    const { html } = await (await reader(`item=${i.id}`)).json();
    expect(html).not.toMatch(/<script|<iframe|<form|<style|<input|onclick|onmouseover|onerror|<img/i);
    expect(html).toContain('Hi');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });

  it('keeps images only when image_reuse allows', async () => {
    const t = '<p>x</p><img src="https://e.test/a.png" alt="a">';
    const no = await add({ imageReuse: 'no' }, { text: t });
    const ok = await add({ imageReuse: 'credit-only' }, { text: t });
    expect((await (await reader(`item=${no.id}`)).json()).html).not.toContain('<img');
    expect((await (await reader(`item=${ok.id}`)).json()).html).toContain('<img');
  });

  it('reader 410 after expiry, and when text is null', async () => {
    const old = await add({}, { textExpiresAt: new Date('2026-12-01T00:00:00Z') });
    const none = await add({}, { text: null });
    expect((await reader(`item=${old.id}`)).status).toBe(410);
    expect((await reader(`item=${none.id}`)).status).toBe(410);
  });

  it('stratechery item returns 403 (external only)', async () => {
    const i = await add({ name: 'Stratechery', feedUrl: 'https://stratechery.com/feed/', homepageUrl: 'https://stratechery.com', domain: 'stratechery.com', embedPolicy: 'reader' });
    expect((await reader(`item=${i.id}`)).status).toBe(403);
  });

  it('a non-reader source returns 403', async () => {
    const i = await add({ embedPolicy: 'external' });
    expect((await reader(`item=${i.id}`)).status).toBe(403);
  });

  it('a paywalled substack item (feed preview only) is external: 403', async () => {
    const i = await add(
      { name: 'Lenny', feedUrl: 'https://www.lennysnewsletter.com/feed', homepageUrl: 'https://www.lennysnewsletter.com', domain: 'lennysnewsletter.com', paywall: 'partial' },
      { extractMode: 'rss', paywalled: true, url: 'https://www.lennysnewsletter.com/p/paid-one', normalizedUrl: 'https://lennysnewsletter.com/p/paid-one' },
    );
    expect((await reader(`item=${i.id}`)).status).toBe(403);
  });

  it('a free item of a partial-paywall substack is served, tagged partial', async () => {
    const i = await add(
      { name: 'Lenny', feedUrl: 'https://www.lennysnewsletter.com/feed', homepageUrl: 'https://www.lennysnewsletter.com', domain: 'lennysnewsletter.com', paywall: 'partial' },
      { extractMode: 'rss', paywalled: false, url: 'https://www.lennysnewsletter.com/p/free-one', normalizedUrl: 'https://lennysnewsletter.com/p/free-one' },
    );
    const res = await reader(`item=${i.id}`);
    expect(res.status).toBe(200);
    expect((await res.json()).paywall).toBe('partial');
  });

  it('looks an item up by ?url=, normalised', async () => {
    const i = await add();
    const res = await reader(`url=${encodeURIComponent(i.url + '?utm_source=x#frag')}`);
    expect(res.status).toBe(200);
    expect((await res.json()).canonical).toBe(i.url);
  });

  it('404 for an unknown item or url, 400 for neither', async () => {
    expect((await reader('item=00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await reader('item=not-a-uuid')).status).toBe(404);
    expect((await reader('url=https%3A%2F%2Fnope.test%2Fx')).status).toBe(404);
    expect((await reader('')).status).toBe(400);
  });

  it('strips javascript: hrefs, svg with script and srcset; images get no-referrer', async () => {
    const t = '<a href="javascript:alert(1)">x</a><svg><script>alert(1)</script><circle onload="a()"/></svg><img src="https://e.test/a.png" srcset="https://e.test/b.png 2x">';
    const i = await add({ imageReuse: 'press-kit' }, { text: t });
    const { html } = await (await reader(`item=${i.id}`)).json();
    expect(html).not.toMatch(/javascript:|<svg|<script|srcset|alert/i);
    expect(html).toContain('referrerpolicy="no-referrer"');
  });

  it('private pdf items return 403 by ?item and ?url, never their text', async () => {
    const i = await add({ origin: 'pdf', visibility: 'private', kind: 'private_pdf' }, { origin: 'pdf', kind: 'pdf', text: 'SECRET PDF TEXT' });
    for (const qs of [`item=${i.id}`, `url=${encodeURIComponent(i.url)}`]) {
      const res = await reader(qs);
      expect(res.status).toBe(403);
      expect(await res.text()).not.toContain('SECRET');
    }
  });
});
