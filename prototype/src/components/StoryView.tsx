import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { BookmarkSimple, BookOpen, BookOpenText, CaretLeft, CaretRight, Check, Lightning, TreeStructure } from '@phosphor-icons/react';
import type { Story } from '../types';
import { SlideBody, type Where } from './Slides';
import { CompanyChip, Logo } from './Logo';
import { useStore } from '../store';
import { themeStyle } from '../theme';
import { scrollBehavior } from '../motion';
import { companyBySlug } from '../data/companies';
import { savedKeyFor, tapTarget, toggleKeyFor } from '../feed-nav';
import { getDepth, onDepth, setDepth } from '../depth';

export interface StoryNav {
  next: () => void;
  prev: () => void;
  goTo: (i: number, smooth?: boolean) => void;
  /** the slide on screen */
  index: () => number;
}

const fmtDate = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function StoryView({
  story: full,
  active,
  initialSlide,
  onCompany,
  onRead,
  registerNav,
  openStory,
  storyOf,
}: {
  story: Story;
  active: boolean;
  initialSlide: number;
  onCompany: (slug: string) => void;
  onRead: (story: Story) => void;
  registerNav: (id: string, nav: StoryNav | null) => void;
  openStory: (id: string) => void;
  /** Looks a story up in everything the app has loaded (feed plus bundled); null when it is not loaded. */
  storyOf: (id: string) => Story | null;
}) {
  // the short version (story.short, at most 10 slides) opens first; the deep dive is story.slides (owner, 2026-12-16)
  const hasShort = !!full.short?.length;
  const [deep, setDeep] = useState(() => !hasShort || getDepth(full.id) === 'deep');
  useEffect(() => onDepth((id, d) => id === full.id && setDeep(!hasShort || d === 'deep')), [full.id, hasShort]);
  const story = useMemo(() => (deep || !full.short?.length ? full : { ...full, slides: full.short }), [deep, full]);
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(initialSlide);
  // the button starts the other version from its first slide (a saved slide opens at its own index instead)
  const switchDepth = () => {
    setDepth(full.id, deep ? 'short' : 'deep');
    track.current?.scrollTo({ left: 0, behavior: 'auto' });
    setIdx(0);
  };
  const [mapReturn, setMapReturn] = useState<number | null>(null);
  const { s, markSlide, setPosition, toggleBookmark } = useStore();
  const restored = useRef(false);

  const go = useCallback((i: number, smooth = true) => {
    const el = track.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(story.slides.length - 1, i));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: scrollBehavior(smooth) });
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
    registerNav(story.id, { next: () => go(idx + 1), prev: () => go(idx - 1), goTo: (i: number, smooth = true) => go(i, smooth), index: () => idx });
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

  // up to 2 related stories; ids that are not loaded are hidden
  const related = useMemo(() => (story.related || []).map(storyOf).filter((x): x is Story => !!x).slice(0, 2), [story.related, storyOf]);

  // Tap to move (owner, 2026-12-15: "tap is for left-right, scroll is for top-bottom"): on every slide, a tap
  // on the left 30% goes back and anywhere else goes forward. A tap is a click whose pointer barely moved
  // (< 10 px), so a swipe never counts; quiz options, links, buttons and the map's branches keep their own click.
  const down = useRef<{ x: number; y: number } | null>(null);
  const onTap = (e: ReactMouseEvent<HTMLElement>, i: number) => {
    const d = down.current;
    down.current = null;
    const to = tapTarget({
      target: e.target as Element,
      within: e.currentTarget,
      clientX: e.clientX,
      clientY: e.clientY,
      down: d,
      rect: e.currentTarget.getBoundingClientRect(),
      index: i,
      count: story.slides.length,
      selection: window.getSelection?.()?.toString(),
    });
    if (to !== null) go(to);
  };

  const done = new Set(s.doneSlides[story.id] || []);
  const pub = story.source;
  // bookmarks are per slide (owner, 2026-12-15); an old story-level bookmark stands for the first slide
  const savedAt = (i: number) => savedKeyFor(s.bookmarks, story, i) !== null;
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
        {/* a story you have finished before: a quiet check beside the counter (owner request 2026-12-10, backlog X3) */}
        {s.finished[story.id] && (
          <span className="read-mark" title="You've read this story">
            <Check size={11} weight="bold" aria-hidden="true" />
            <span>Read</span>
          </span>
        )}
        {hasShort && (
          // two round icons: the bolt is the short version, the book the deep dive (owner, 2026-12-28)
          <span className="depth" role="group" aria-label="Story length">
            <button className={`depth-btn${!deep ? ' on' : ''}`} onClick={() => deep && switchDepth()} aria-pressed={!deep} aria-label={`Short version, ${full.short!.length} slides`} title="Short version">
              <Lightning size={15} weight="fill" aria-hidden="true" />
            </button>
            <button className={`depth-btn${deep ? ' on' : ''}`} onClick={() => !deep && switchDepth()} aria-pressed={deep} aria-label={`Deep dive, ${full.slides.length} slides`} title="Deep dive">
              <BookOpen size={15} weight="bold" aria-hidden="true" />
            </button>
          </span>
        )}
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
            {...(Math.abs(i - idx) > 1 ? { inert: '' } : {})}
          >
            <FitInner
              live={Math.abs(i - idx) <= 2}
              onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
              onClick={(e) => onTap(e, i)}
            >
              {Math.abs(i - idx) <= 2 ? <SlideBody story={story} slide={sl} index={i} jump={jump} where={whereOf(i)} openStory={openStory} related={related} goTo={go} /> : <h2 className="s-h">{sl.h}</h2>}
            </FitInner>
            {/* footers far from the current slide stay empty (same height): 45 full footers per story made scrolling heavy */}
            {Math.abs(i - idx) > 2 ? <footer className="slide-foot" aria-hidden="true" /> : <footer className="slide-foot">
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
                className={`icon-btn${savedAt(i) ? ' on' : ''}`}
                onClick={() => toggleBookmark(toggleKeyFor(s.bookmarks, story, i))}
                aria-pressed={savedAt(i)}
                aria-label={savedAt(i) ? 'Remove this slide from saved' : 'Save this slide'}
              >
                <BookmarkSimple size={19} weight={savedAt(i) ? 'fill' : 'regular'} />
              </button>
              <button className="icon-btn" onClick={() => onRead(story)} aria-label="Read the full original">
                <BookOpenText size={19} />
              </button>
            </footer>}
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

/** Most fit steps (styles.css .slide-inner[data-fit]); each tightens spacing and type, never below 14px body text. */
const MAX_FIT = 4;
/** Overflow this small (sub-pixel rounding) is not content: the slide does not scroll for it. Anything more is real text and must stay reachable (layout audit, 360x640). */
const FIT_SLACK = 2;

/**
 * The slide's scroll box. When its content is taller than the box (long text, or a device whose fonts run
 * larger, like Linux CI), it steps through data-fit="1" to "3" (the last hides the decorative icon) until the content fits or the steps run out;
 * phones 760px tall or less may still scroll inside the slide after that (PRD A2 AC6).
 */
function FitInner({ live, children, ...rest }: { live: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !live) return;
    // A slide that fits must not be a scroll box at all: one that scrolls by a few pixels catches the
    // vertical swipe meant for the feed, so the reader had to swipe twice to reach the next story
    // (owner, 2026-12-15, figure-index-human-data slide 1). data-still="1" keeps scrolling for real overflow.
    const fit = () => {
      el.dataset.fit = '0';
      delete el.dataset.still;
      for (let f = 1; f <= MAX_FIT && el.scrollHeight - el.clientHeight > 2; f++) el.dataset.fit = String(f);
      if (el.scrollHeight - el.clientHeight > FIT_SLACK) el.dataset.still = '1';
      else el.scrollTop = 0;
    };
    fit();
    let alive = true;
    document.fonts?.ready.then(() => alive && fit());
    // the box keeps its size when the content grows (fonts, images, a diagram laying out), so watch the content too
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [live]);
  return (
    <div ref={ref} className="slide-inner" {...rest}>
      {children}
    </div>
  );
}
