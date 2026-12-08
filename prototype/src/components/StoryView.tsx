import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BookmarkSimple, BookOpenText, CaretLeft, CaretRight, TreeStructure } from '@phosphor-icons/react';
import type { Story } from '../types';
import { SlideBody, type Where } from './Slides';
import { CompanyChip, Logo } from './Logo';
import { useStore } from '../store';
import { themeStyle } from '../theme';
import { companyBySlug } from '../data/companies';

export interface StoryNav {
  next: () => void;
  prev: () => void;
  goTo: (i: number, smooth?: boolean) => void;
}

const fmtDate = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function StoryView({
  story,
  active,
  initialSlide,
  onCompany,
  onRead,
  registerNav,
  openStory,
  titleOf,
}: {
  story: Story;
  active: boolean;
  initialSlide: number;
  onCompany: (slug: string) => void;
  onRead: (story: Story) => void;
  registerNav: (id: string, nav: StoryNav | null) => void;
  openStory: (id: string) => void;
  titleOf: (id: string) => string | null;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(initialSlide);
  const [mapReturn, setMapReturn] = useState<number | null>(null);
  const { s, markSlide, setPosition, toggleBookmark } = useStore();
  const restored = useRef(false);

  const go = useCallback((i: number, smooth = true) => {
    const el = track.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(story.slides.length - 1, i));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  }, [story.slides.length]);

  // restore reading position once
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (initialSlide > 0) requestAnimationFrame(() => go(initialSlide, false));
  }, [initialSlide, go]);

  // track which slide is in view
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let t = 0;
    const onScroll = () => {
      cancelAnimationFrame(t);
      t = requestAnimationFrame(() => {
        const i = Math.round(el.scrollLeft / el.clientWidth);
        setIdx(i);
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // a slide counts as read after ~1.2s in view while the story is active
  useEffect(() => {
    if (!active) return;
    setPosition(story.id, idx);
    const sl = story.slides[idx];
    if (!sl) return;
    const t = setTimeout(() => markSlide(story, sl.id, idx), 1200);
    return () => clearTimeout(t);
  }, [active, idx, story, markSlide, setPosition]);

  useEffect(() => {
    registerNav(story.id, { next: () => go(idx + 1), prev: () => go(idx - 1), goTo: (i: number, smooth = true) => go(i, smooth) });
    return () => registerNav(story.id, null);
  }, [story.id, idx, go, registerNav]);

  const mapIndex = story.slides.findIndex((x) => x.kind === 'mindmap');
  // which mind-map branch each slide belongs to: the branch whose target is the latest one at or before it
  const whereOf = useMemo(() => {
    const mm = story.slides[mapIndex];
    if (!mm || mm.kind !== 'mindmap') return () => null;
    const targets = mm.branches
      .map((b, bi) => ({ bi, at: story.slides.findIndex((x) => x.id === b.target) }))
      .filter((t) => t.at > mapIndex)
      .sort((a, b) => a.at - b.at);
    const labels = mm.branches.map((b) => b.label);
    return (i: number): Where | null => {
      const t = [...targets].reverse().find((t) => t.at <= i);
      return t ? { branch: t.bi, labels, mapId: mm.id } : null;
    };
  }, [story.slides, mapIndex]);
  const jump = useCallback(
    (id: string) => {
      const i = story.slides.findIndex((x) => x.id === id);
      if (i < 0) return;
      setMapReturn(idx);
      go(i);
    },
    [story.slides, idx, go],
  );

  const done = new Set(s.doneSlides[story.id] || []);
  const pub = story.source;
  const storyKey = story.id;
  const saved = s.bookmarks.includes(storyKey);
  const style = themeStyle(story.theme) as CSSProperties;

  return (
    <section className={`story theme-${story.theme}`} style={style} aria-roledescription="story" aria-label={story.slides[0].h}>
      <div className="seg" aria-hidden="true">
        {story.slides.map((sl, i) => (
          <span key={sl.id} className={i === idx ? 'cur' : done.has(sl.id) ? 'done' : ''} />
        ))}
      </div>
      <header className="story-top">
        <div className="subjects">
          {story.subjects.map((c) => (
            <CompanyChip key={c} slug={c} onOpen={onCompany} />
          ))}
        </div>
        <span className="count" aria-live="polite">
          {idx + 1}/{story.slides.length}
        </span>
      </header>

      <div className="track" ref={track} tabIndex={-1} aria-live="off">
        {story.slides.map((sl, i) => (
          <article
            key={sl.id}
            className={`slide kind-${sl.kind}`}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${story.slides.length}: ${sl.h}`}
            aria-hidden={Math.abs(i - idx) > 1}
          >
            <div className="slide-inner">
              {Math.abs(i - idx) <= 2 ? <SlideBody story={story} slide={sl} index={i} jump={jump} where={whereOf(i)} openStory={openStory} loops={(story.related || []).map((id) => ({ id, title: titleOf(id) || '' })).filter((l) => l.title)} /> : <h2 className="s-h">{sl.h}</h2>}
            </div>
            <footer className="slide-foot">
              <button className="pub" onClick={() => (pub.publisherSlug ? onCompany(pub.publisherSlug) : onRead(story))} aria-label={`Publisher: ${pub.publisher}`}>
                {pub.publisherSlug && companyBySlug(pub.publisherSlug) ? <Logo slug={pub.publisherSlug} size={13} /> : null}
                <span>{pub.publisher}</span>
              </button>
              <time dateTime={pub.date}>{fmtDate(pub.date)}</time>
              <span className="foot-gap" />
              {mapIndex >= 0 && i !== mapIndex && (
                <button
                  className={`map-btn${mapReturn !== null ? ' on' : ''}`}
                  onClick={() => {
                    go(mapIndex);
                    setMapReturn(null);
                  }}
                  aria-label={mapReturn !== null ? 'Back to the mind map' : 'Open the mind map'}
                >
                  <TreeStructure size={17} weight={mapReturn !== null ? 'fill' : 'regular'} aria-hidden="true" />
                  {mapReturn !== null && <span>Back to map</span>}
                </button>
              )}
              <button
                className={`icon-btn${saved ? ' on' : ''}`}
                onClick={() => toggleBookmark(storyKey)}
                aria-pressed={saved}
                aria-label={saved ? 'Remove bookmark' : 'Bookmark this story'}
              >
                <BookmarkSimple size={19} weight={saved ? 'fill' : 'regular'} />
              </button>
              <button className="icon-btn" onClick={() => onRead(story)} aria-label="Read the full original">
                <BookOpenText size={19} />
              </button>
            </footer>
          </article>
        ))}
      </div>

      <div className="story-nav">
        <button className="icon-btn" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous slide">
          <CaretLeft size={18} weight="bold" />
        </button>
        <button className="icon-btn" onClick={() => go(idx + 1)} disabled={idx === story.slides.length - 1} aria-label="Next slide">
          <CaretRight size={18} weight="bold" />
        </button>
      </div>
    </section>
  );
}
