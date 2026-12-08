import { useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, ArrowSquareOut, Cards, Newspaper, Target, BookmarkSimple } from '@phosphor-icons/react';
import type { Story } from '../types';
import { companyBySlug } from '../data/companies';
import { Logo } from './Logo';
import { useStore } from '../store';

// A company as a map: the company at the top, a timeline spine running down through everything the library
// holds on it — our stories (open the slides), its own dated decisions and independent coverage (open the source).

type Item =
  | { kind: 'story'; date: string; title: string; story: Story; by: string; role: 'subject' | 'mention' | 'publisher' }
  | { kind: 'decision' | 'coverage'; date: string; title: string; url: string; by: string };

const fmt = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : /^\d{4}-\d{2}$/.test(d)
      ? new Date(d + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      : d;

export function CompanyPage({
  slug,
  stories,
  onClose,
  onOpenStory,
}: {
  slug: string;
  stories: Story[];
  onClose: () => void;
  onOpenStory: (id: string) => void;
}) {
  const c = companyBySlug(slug);
  const { s } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const { dated, undated } = useMemo(() => {
    const items: Item[] = [];
    for (const st of stories) {
      const role = st.subjects.includes(slug) ? 'subject' : st.source.publisherSlug === slug ? 'publisher' : st.mentions?.includes(slug) ? 'mention' : null;
      if (role) items.push({ kind: 'story', date: st.source.date, title: st.slides[0].h, story: st, by: st.source.publisher, role });
    }
    const storyUrls = new Set(stories.map((x) => x.source.url));
    for (const e of c?.events || []) {
      if (storyUrls.has(e.url)) continue;
      items.push({ kind: e.kind, date: e.date, title: e.title, url: e.url, by: e.kind === 'decision' ? c?.name || slug : e.publisher || 'Independent' });
    }
    const dated = items.filter((i) => i.date).sort((a, b) => a.date.localeCompare(b.date));
    const undated = items.filter((i) => !i.date);
    return { dated, undated };
  }, [stories, slug, c]);

  const counts = {
    story: dated.concat(undated).filter((i) => i.kind === 'story').length,
    decision: dated.filter((i) => i.kind === 'decision').length,
    coverage: dated.concat(undated).filter((i) => i.kind === 'coverage').length,
  };

  let lastYear = '';
  return (
    <div className="cpage" role="dialog" aria-modal="true" aria-label={`${c?.name || slug}: everything in your library`} tabIndex={-1} ref={ref}>
      <header className="cpage-bar">
        <button className="icon-btn" onClick={onClose} aria-label="Back to the feed">
          <ArrowLeft size={20} />
        </button>
        <span className="cpage-title">{c?.name || slug}</span>
      </header>
      <div className="cpage-scroll">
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
        </div>

        <ol className="spine" aria-label="Timeline, oldest first">
          {dated.map((it, i) => {
            const y = it.date.slice(0, 4);
            const showYear = y !== lastYear;
            lastYear = y;
            return (
              <li key={i} className={`sp-row ${i % 2 ? 'right' : 'left'}${showYear ? ' has-year' : ''}`}>
                {showYear && <span className="sp-year">{y}</span>}
                <span className={`sp-dot k-${it.kind}`} aria-hidden="true" />
                <svg className="sp-branch" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 20 C 40 20, 50 6, 100 6" className={`k-${it.kind}`} />
                </svg>
                <Node it={it} done={it.kind === 'story' && !!s.finished[it.story.id]} saved={it.kind === 'story' && s.bookmarks.includes(it.story.id)} onOpenStory={onOpenStory} />
              </li>
            );
          })}
        </ol>

        {undated.length > 0 && (
          <section className="cpage-more">
            <h2>Ongoing reading</h2>
            <ul>
              {undated.map((it, i) => (
                <li key={i}>
                  <Node it={it} onOpenStory={onOpenStory} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="sim-note">Built from your library: stories in the feed plus the dated decisions and coverage in library/companies/{slug}.md. In v2 this page also draws the concept links from the knowledge graph.</p>
      </div>
    </div>
  );
}

function Node({ it, done, saved, onOpenStory }: { it: Item; done?: boolean; saved?: boolean; onOpenStory: (id: string) => void }) {
  if (it.kind === 'story') {
    return (
      <button className="sp-node k-story" onClick={() => onOpenStory(it.story.id)} aria-label={`Open the slides: ${it.title}`}>
        <span className="sp-meta">
          <Cards size={13} weight="fill" aria-hidden="true" />
          <time>{fmt(it.date)}</time>
          {saved && <BookmarkSimple size={12} weight="fill" aria-label="Saved" />}
        </span>
        <strong>{it.title}</strong>
        <span className="sp-by">
          {it.by}, {it.story.slides.length} slides{done ? ', finished' : ''}
          {it.role === 'mention' ? ', mentions it' : ''}
        </span>
      </button>
    );
  }
  return (
    <a className={`sp-node k-${it.kind}`} href={it.url} target="_blank" rel="noreferrer">
      <span className="sp-meta">
        {it.kind === 'decision' ? <Target size={13} weight="bold" aria-hidden="true" /> : <Newspaper size={13} aria-hidden="true" />}
        {it.date && <time>{fmt(it.date)}</time>}
        <ArrowSquareOut size={12} aria-hidden="true" />
      </span>
      <strong>{it.title}</strong>
      <span className="sp-by">{it.by}</span>
    </a>
  );
}
