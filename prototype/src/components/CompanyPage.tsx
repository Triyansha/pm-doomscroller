import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowSquareOut, Cards, CheckCircle, Funnel, Newspaper, Target, BookmarkSimple } from '@phosphor-icons/react';
import type { Story } from '../types';
import type { TimelineNode } from '../../../shared/timeline';
import { companyBySlug } from '../data/companies';
import { fetchTimeline } from '../api';
import { sourceHref } from '../source-url';
import { Logo } from './Logo';
import { ReaderSheet } from './Sheets';
import { normalizeUrl, useStore } from '../store';
import { useDialog } from '../dialog';
import { Strip } from './Chrome';
import { BUSINESS } from '../data/business.generated';
import { BusinessModel, type StoryLinkProps } from './BusinessModel';
import { storySaved } from '../feed-nav';

// A company as a map: the company at the top, a timeline spine running down through everything the library
// holds on it (PRD-v2 C2). Data comes from GET /api/company/:slug/timeline; offline or on an error the page
// falls back to the bundled events (companies.generated.ts) merged with the stories the feed already has.
// A company with a business model (library/business/<slug>.json, plan 2026-12-12) opens with it at the top;
// its "See N stories" links filter this timeline. Without one the page is unchanged.

type Item = {
  kind: TimelineNode['kind'];
  date: string | null;
  title: string;
  by: string;
  url: string;
  storyId?: string;
  embedPolicy?: TimelineNode['embedPolicy'];
  role?: 'subject' | 'mention' | 'publisher';
};

// Scroll position per company, kept while the app runs, so coming back (Back from a story or the reader)
// lands where you were (C2 AC4).
const scrollMemo = new Map<string, number>();

const fmt = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : /^\d{4}-\d{2}$/.test(d)
      ? new Date(d + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      : d;

const KIND_LABEL: Record<Item['kind'], string> = { story: 'Story', decision: 'Decision', coverage: 'Coverage', article: 'Article' };

/** A node the reader sheet can show: it only reads the source, never slides. */
const asStory = (it: Item): Story =>
  ({
    id: `node:${it.url}`,
    subjects: [],
    slides: [],
    source: { url: it.url, title: it.title, publisher: it.by, date: it.date ?? '', embedPolicy: it.embedPolicy },
  }) as unknown as Story;

export function CompanyPage({
  slug,
  stories,
  onClose,
  onOpenStory,
  onFilter,
  backLabel = 'Back to the feed',
}: {
  slug: string;
  stories: Story[];
  onClose: () => void;
  /** false when the story is not loaded in the feed: the page opens its source instead */
  onOpenStory: (id: string) => boolean | void;
  /** show only this company's stories in the feed */
  onFilter?: () => void;
  backLabel?: string;
}) {
  const c = companyBySlug(slug);
  const model = BUSINESS[slug];
  // "See N stories" on a business line: the timeline shows only that line's stories
  const [only, setOnly] = useState<{ ids: Set<string>; label: string; line: string } | null>(null);
  const storiesRef = useRef<HTMLElement>(null);
  const jump = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true); // true until the reader scrolls: then the page stops repositioning itself
  const [reading, setReading] = useState<Item | null>(null);
  const [remote, setRemote] = useState<TimelineNode[] | null>(null);
  const readingRef = useRef(false);
  readingRef.current = reading !== null;

  useDialog(ref, () => !readingRef.current && onClose());

  useEffect(() => {
    let live = true;
    setRemote(null);
    setOnly(null);
    fetchTimeline(slug).then((n) => live && setRemote(n));
    return () => {
      live = false;
    };
  }, [slug]);

  const storyById = useMemo(() => new Map(stories.map((x) => [x.id, x])), [stories]);

  const all = useMemo<Item[]>(() => {
    if (remote) {
      return remote.map((n) => ({
        kind: n.kind, date: n.date, title: n.title, by: n.publisher, url: n.url, storyId: n.storyId, embedPolicy: n.embedPolicy,
        role: n.storyId ? roleOf(storyById.get(n.storyId), slug) : undefined,
      }));
    }
    const items: Item[] = [];
    for (const st of stories) {
      const role = roleOf(st, slug);
      if (role) items.push({ kind: 'story', date: st.source.date || null, title: st.slides[0].h, by: st.source.publisher, url: st.source.url, storyId: st.id, role });
    }
    // dedupe by normalised URL: a story replaces the decision or coverage node of its own source (TD §4.10)
    const seen = new Set(stories.map((x) => normalizeUrl(x.source.url) ?? x.source.url));
    for (const e of c?.events || []) {
      const key = normalizeUrl(e.url) ?? e.url;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ kind: e.kind, date: e.date || null, title: e.title, url: e.url, by: e.kind === 'decision' ? c?.name || slug : e.publisher || 'Independent' });
    }
    return items;
  }, [remote, stories, storyById, slug, c]);

  const shown = useMemo(() => (only ? all.filter((i) => i.storyId && only.ids.has(i.storyId)) : all), [all, only]);
  const { dated, undated } = useMemo(
    () => ({
      dated: shown.filter((i) => i.date).sort((a, b) => a.date!.localeCompare(b.date!)),
      undated: shown.filter((i) => !i.date),
    }),
    [shown],
  );

  // Open on the newest node, or back where you were (C2 AC1, AC4). Repeats when the API data replaces the
  // bundled fallback, until the reader scrolls.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !pinned.current) return;
    const saved = scrollMemo.get(slug);
    if (saved !== undefined) el.scrollTop = saved;
    else if (!model) el.querySelector('.sp-row:last-child')?.scrollIntoView?.({ block: 'center' }); // a business model opens at the top
  }, [slug, dated, model]);

  // after "See N stories": bring the filtered timeline into view
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    storiesRef.current?.scrollIntoView?.({ block: 'start' });
    storiesRef.current?.focus({ preventScroll: true });
  }, [only]);

  const storyIds = useMemo(() => new Set(all.flatMap((i) => (i.storyId ? [i.storyId] : []))), [all]);
  const links: StoryLinkProps = {
    count: (ids) => ids.filter((id) => storyIds.has(id)).length,
    onSee: (ids, label, line) => {
      pinned.current = false;
      jump.current = true;
      setOnly({ ids: new Set(ids), label, line });
    },
    active: only?.line,
  };

  const counts = {
    story: all.filter((i) => i.kind === 'story').length,
    decision: all.filter((i) => i.kind === 'decision').length,
    coverage: all.filter((i) => i.kind === 'coverage' || i.kind === 'article').length,
  };
  const primary = (c?.links || []).filter((l) => l.label !== '_publisher');

  const open = (it: Item) => {
    if (it.storyId && onOpenStory(it.storyId) !== false) return;
    if (it.embedPolicy) return setReading(it);
    const href = sourceHref(it.url);
    if (href) window.open(href, '_blank', 'noopener,noreferrer');
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    pinned.current = false;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const nodes = [...(scroller.current?.querySelectorAll<HTMLElement>('.sp-node') ?? [])];
    if (!nodes.length) return;
    const at = nodes.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'ArrowDown' ? (at < 0 ? 0 : Math.min(at + 1, nodes.length - 1)) : at < 0 ? nodes.length - 1 : Math.max(at - 1, 0);
    e.preventDefault();
    nodes[next]!.focus();
    nodes[next]!.scrollIntoView?.({ block: 'nearest' });
  };

  let lastYear = '';
  // the feed, narrowed to this company (owner, 2026-12-15: a tap on the Companies list now opens this page)
  const feedBtn =
    onFilter && counts.story > 0 ? (
      <button type="button" className="pill cpage-feed" onClick={onFilter}>
        <Funnel size={14} weight="bold" aria-hidden="true" /> Only {c?.name || slug} in the feed
      </button>
    ) : null;
  const node = (it: Item) => <Node it={it} story={it.storyId ? storyById.get(it.storyId) : undefined} onOpen={open} />;
  return (
    <div className="cpage" role="dialog" aria-modal="true" aria-label={`${c?.name || slug}: everything in your library`} tabIndex={-1} ref={ref}>
      <Strip back={{ label: backLabel, onClick: onClose }} />
      <div
        className="cpage-scroll"
        ref={scroller}
        onKeyDown={onKeyDown}
        onWheel={() => (pinned.current = false)}
        onTouchStart={() => (pinned.current = false)}
        onScroll={(e) => scrollMemo.set(slug, e.currentTarget.scrollTop)}
      >
        {model && <BusinessModel model={model} links={links} />}
        {model ? (
          <section className="cpage-stories" data-sec="Stories" aria-labelledby="cpage-stories-h" ref={storiesRef} tabIndex={-1}>
            <h2 id="cpage-stories-h">Stories</h2>
            {primary.length > 0 && <PrimarySources primary={primary} />}
            <Legend counts={counts} />
            {feedBtn}
            {only && (
              <div className="cpage-filter">
                <span aria-live="polite">
                  Showing {shown.length} {shown.length === 1 ? 'story' : 'stories'} about {only.label}
                </span>
                <button type="button" onClick={() => setOnly(null)}>
                  Show all
                </button>
              </div>
            )}
          </section>
        ) : (
        <div className="cpage-hero">
          <div className="cpage-mark">
            <Logo slug={slug} size={44} />
          </div>
          <h1>{c?.name || slug}</h1>
          {c?.mission && (
            <p className="cpage-mission">
              {c.mission}
              {c.missionUrl && (
                <a href={c.missionUrl} target="_blank" rel="noreferrer" aria-label="Mission source">
                  <ArrowSquareOut size={13} />
                </a>
              )}
            </p>
          )}
          {primary.length > 0 && <PrimarySources primary={primary} />}
          <Legend counts={counts} />
          {feedBtn}
        </div>
        )}

        <ol className="spine" aria-label="Timeline, oldest first">
          {dated.map((it, i) => {
            const y = it.date!.slice(0, 4);
            const showYear = y !== lastYear;
            lastYear = y;
            return (
              <li key={`${i}:${it.storyId ?? it.url}`} className={`sp-row ${i % 2 ? 'right' : 'left'}${showYear ? ' has-year' : ''}`}>
                {showYear && <span className="sp-year">{y}</span>}
                <span className={`sp-dot k-${it.kind}`} aria-hidden="true" />
                <svg className="sp-branch" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 20 C 40 20, 50 6, 100 6" className={`k-${it.kind}`} />
                </svg>
                {node(it)}
              </li>
            );
          })}
        </ol>

        {undated.length > 0 && (
          <section className="cpage-more">
            <h2>Undated</h2>
            <ul>
              {undated.map((it, i) => (
                <li key={`${i}:${it.storyId ?? it.url}`}>{node(it)}</li>
              ))}
            </ul>
          </section>
        )}
        <p className="sim-note">Built from your library: stories in the feed plus the decisions, coverage and newly read articles on {c?.name || slug}. In v2 this page also draws the concept links from the knowledge graph.</p>
      </div>
      {reading && <ReaderSheet story={asStory(reading)} onClose={() => setReading(null)} />}
    </div>
  );
}

function PrimarySources({ primary }: { primary: { label: string; url: string }[] }) {
  return (
    <ul className="cpage-sources" aria-label="Primary sources">
      {primary.map((l) => (
        <li key={l.url}>
          <a className="pill" href={l.url} target="_blank" rel="noreferrer">
            {l.label.replace(/\s*\(.*$/, '')} <ArrowSquareOut size={12} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function Legend({ counts }: { counts: { story: number; decision: number; coverage: number } }) {
  return (
    <ul className="cpage-legend" aria-label="Legend">
      <li className="lg-story">
        <Cards size={14} weight="fill" aria-hidden="true" /> {counts.story} stories with slides
      </li>
      <li className="lg-decision">
        <Target size={14} weight="bold" aria-hidden="true" /> {counts.decision} decisions
      </li>
      <li className="lg-coverage">
        <Newspaper size={14} aria-hidden="true" /> {counts.coverage} outside reads
      </li>
    </ul>
  );
}

function roleOf(st: Story | undefined, slug: string): Item['role'] | undefined {
  if (!st) return undefined;
  return st.subjects.includes(slug) ? 'subject' : st.source.publisherSlug === slug ? 'publisher' : st.mentions?.includes(slug) ? 'mention' : undefined;
}

function Node({ it, story, onOpen }: { it: Item; story?: Story; onOpen: (it: Item) => void }) {
  const { s } = useStore();
  const n = story?.slides.length;
  const done = !!(story && s.finished[story.id]);
  const saved = !!story && storySaved(s.bookmarks, story.id);
  const started = !!story && !done && ((s.doneSlides[story.id]?.length ?? 0) > 0 || (s.slidePos[story.id] ?? 0) > 0);
  const label = it.kind === 'story' && n ? `Story, ${n} slides` : KIND_LABEL[it.kind];
  const progress = started && n ? `Slide ${Math.min((s.slidePos[story!.id] ?? 0) + 1, n)} of ${n}` : '';
  const Icon = it.kind === 'story' ? Cards : it.kind === 'decision' ? Target : Newspaper;
  return (
    <button className={`sp-node k-${it.kind}`} onClick={() => onOpen(it)} aria-label={`${it.kind === 'story' ? 'Open the slides' : 'Open the source'}: ${it.title}. ${label}${done ? ', finished' : ''}${progress ? `, ${progress}` : ''}. ${it.by}${it.date ? `, ${fmt(it.date)}` : ''}`}>
      <span className="sp-meta">
        <Icon size={13} weight={it.kind === 'story' ? 'fill' : it.kind === 'decision' ? 'bold' : 'regular'} aria-hidden="true" />
        {it.date && <time>{fmt(it.date)}</time>}
        {saved && <BookmarkSimple size={12} weight="fill" aria-hidden="true" />}
        {it.kind !== 'story' && <ArrowSquareOut size={12} aria-hidden="true" />}
      </span>
      <strong>{it.title}</strong>
      <span className="sp-tag">{label}</span>
      {done && (
        <span className="sp-state">
          <CheckCircle size={13} weight="fill" aria-hidden="true" /> Finished
        </span>
      )}
      {progress && <span className="sp-state">{progress}</span>}
      <span className="sp-by">
        {it.by}
        {it.role === 'mention' ? ', mentions it' : ''}
      </span>
    </button>
  );
}
