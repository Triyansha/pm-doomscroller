import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TestersSheet } from './components/TestersSheet';
import { StoryView, type StoryNav } from './components/StoryView';
import { FeedbackButton, FeedbackSheet } from './components/Feedback';
import { Welcome, markWelcomed, markMenuSeen } from './components/Welcome';
import { CostSheet, ProfileSheet, ReaderSheet, ShortcutSheet, SubmitSheet } from './components/Sheets';
import { ChromeProvider, CompaniesPage, Menu, Strip, Tags, tintClass, tintOf, tintStyle, useWide, CHROME_TINT, type ChromeApi } from './components/Chrome';
import { themeStyle } from './theme';
import { StaleBanner } from './components/StaleBanner';
import { CompanyPage } from './components/CompanyPage';
import { sectionInView } from './components/BusinessModel';
import { fetchNewStories, isLane, laneOf, type Lane } from './api';
import { insertAfterCurrent } from '../../shared/rank';
import { companyBySlug } from './data/companies';
import { levelOf, useStore } from './store';
import { opensAtTop, shouldApplyRemotePosition } from './resume';
import { scrollBehavior } from './motion';
import type { Story } from './types';

type Overlay =
  | { k: 'feedback'; from?: string; section?: string } // from: the company page it was opened on, which stays open under it; section: the part of it in view
  | { k: 'company'; slug: string }
  | { k: 'reader'; story: Story }
  | { k: 'submit' }
  | { k: 'cost' }
  | { k: 'testers' }
  | { k: 'profile' }
  | { k: 'companies' }
  | { k: 'keys' }
  | null;

/**
 * `audit`: the ?audit=<storyId> mode (audit.ts, main.tsx): `stories` is the one pending story from
 * /api/audit/pending and the app makes no background calls of its own (no private-story poll).
 */
const LANE_KEY = 'pmds:lane';
function readLane(): Lane | null {
  try {
    const v = localStorage.getItem(LANE_KEY);
    return isLane(v) ? v : null;
  } catch {
    return null;
  }
}
function writeLane(l: Lane | null) {
  try {
    if (l) localStorage.setItem(LANE_KEY, l);
    else localStorage.removeItem(LANE_KEY);
  } catch {
    /* private mode: not remembered */
  }
}
/**
 * A story's lane from the server, else (offline, bundled stories) 'research' for an arXiv paper,
 * 'company' when a company published it, 'blog' otherwise.
 */
function storyLane(st: Story): Lane {
  return laneOf(st.id, () => {
    if (/^https?:\/\/(www\.)?arxiv\.org\//i.test(st.source.url)) return 'research';
    const c = st.source.publisherSlug ? companyBySlug(st.source.publisherSlug) : undefined;
    return c && !c.links.some((l) => l.label === '_publisher') ? 'company' : 'blog';
  });
}

/** Stories drawn on each side of the one on screen; the rest of the feed is empty placeholders. */
const FEED_WINDOW = 2;

export default function App({ stories, offline = false, audit = false, stale, role = 'owner', welcome: showWelcome = false, viewerName }: { stories: Story[]; offline?: boolean; audit?: boolean; stale?: string; role?: 'owner' | 'tester'; welcome?: boolean; viewerName?: string }) {
  const owner = role === 'owner';
  // beta welcome cover (components/Welcome.tsx); the feed waits behind it
  const [welcome, setWelcome] = useState(showWelcome && !audit);
  const store = useStore();
  const { s, toasts, toggleBookmark } = store;
  // F6: ordered once, when the app opens. Stories that arrive later never reshuffle it.
  // Newest arrival first: /api/feed already sends stories by publish time, so a story about an older
  // article still lands at the top on the run that brings it in (owner, 2026-12-12). The bundled
  // offline stories have no publish time and are sorted by article date in main.tsx.
  const [ordered, setOrdered] = useState(stories);
  const sRef = useRef(s);
  sRef.current = s;
  const activeRef = useRef<string | null>(null);
  // Stories that arrive in /api/feed after the app opened; the ones already in `stories` are not
  // repeated. Written from your PDFs (private): newest first at the top of the feed, with a toast,
  // because you just sent the file. Daily stories: ranked and inserted right after the story on
  // screen, never above it (insertAfterCurrent).
  const [userStories, setUserStories] = useState<Story[]>([]);
  const seenUser = useRef<Set<string>>(new Set(stories.map((x) => x.id)));
  // An hour of slack for a phone clock that runs ahead of the server's.
  const since = useRef(new Date(Date.now() - 60 * 60_000));
  const loadUser = useCallback(async () => {
    const got = (await fetchNewStories(since.current)).filter((x) => !seenUser.current.has(x.id));
    if (!got.length) return;
    got.forEach((x) => seenUser.current.add(x.id));
    const pdf = got.filter((x) => x.private === true);
    const daily = got.filter((x) => x.private !== true);
    pdf.forEach((x) => store.notify(`New story from your PDF: ${x.slides[0].h}`));
    if (pdf.length) setUserStories((prev) => [...pdf, ...prev]);
    if (daily.length) setOrdered((prev) => insertAfterCurrent(prev, activeRef.current, daily, sRef.current, new Date()));
  }, [store]);
  useEffect(() => {
    if (audit) return;
    loadUser();
    // no polling while the app is in the background; catch up as soon as it is visible again
    const visible = () => document.visibilityState === 'visible';
    const t = setInterval(() => visible() && loadUser(), 15000);
    const onShow = () => visible() && loadUser();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [loadUser, audit]);
  const allStories = useMemo(() => [...userStories, ...ordered], [userStories, ordered]);
  const [filter, setFilter] = useState<string | null>(null);
  // Companies | Blogs filter on top of the feed (owner, 2026-12-12), remembered on this device. It is set
  // from the menu and shown as a tag under the strip (glass D1); the audit mode shows its one story unfiltered.
  const [laneState, setLaneState] = useState<Lane | null>(readLane);
  const lane = audit ? null : laneState;
  const setLane = useCallback((l: Lane | null) => {
    setLaneState(l);
    writeLane(l);
    feed.current?.scrollTo({ top: 0, behavior: scrollBehavior(false) });
  }, []);
  // the glass menu (top right of the strip); it opens over the feed and over the chrome pages
  const [menuOpen, setMenuOpen] = useState(false);
  const wide = useWide();
  const [overlay, setOverlay] = useState<Overlay>(null);
  // Something new on top that you haven't seen: open there instead of where you left off (owner, 2026-12-12).
  const startTop = useRef(!audit && opensAtTop(ordered[0]?.id, s.seenStories));
  const [active, setActive] = useState<string>(() => !startTop.current && s.position?.story && stories.some((x) => x.id === s.position!.story) ? s.position.story : ordered[0].id);
  activeRef.current = active;
  const feed = useRef<HTMLDivElement>(null);
  const navs = useRef<Record<string, StoryNav | null>>({});
  const resumed = useRef(false);

  const visible = useMemo(() => {
    let all = [...userStories, ...ordered];
    if (lane) all = all.filter((x) => storyLane(x) === lane);
    return filter ? all.filter((x) => x.subjects.includes(filter) || x.mentions?.includes(filter) || x.source.publisherSlug === filter) : all;
  }, [ordered, filter, userStories, lane]);

  // A slide jump into a story that is not drawn yet waits here until that story mounts (FEED_WINDOW).
  const pendingJump = useRef<{ id: string; slide: number } | null>(null);
  const registerNav = useCallback((id: string, nav: StoryNav | null) => {
    navs.current[id] = nav;
    const p = pendingJump.current;
    if (nav && p?.id === id) {
      pendingJump.current = null;
      requestAnimationFrame(() => nav.goTo(p.slide, false));
    }
  }, []);
  const jumpToSlide = useCallback((id: string, slide: number, smooth = true) => {
    const nav = navs.current[id];
    if (nav) nav.goTo(slide, smooth);
    else pendingJump.current = { id, slide };
  }, []);

  // the feed draws stories within FEED_WINDOW of this one (scrolling 200 stories x 45 slides as DOM was janky)
  const activeIndex = Math.max(0, visible.findIndex((x) => x.id === active));

  // which story is on screen
  useEffect(() => {
    const root = feed.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setActive((e.target as HTMLElement).dataset.id!)),
      { root, threshold: 0.6 },
    );
    root.querySelectorAll('[data-id]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [visible]);

  const scrollToStory = useCallback((id: string, smooth = true) => {
    const el = feed.current?.querySelector(`[data-id="${id}"]`) as HTMLElement | null;
    if (el && feed.current) feed.current.scrollTo({ top: el.offsetTop, behavior: scrollBehavior(smooth) });
  }, []);

  // resume where you stopped
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    if (s.position && !startTop.current) requestAnimationFrame(() => scrollToStory(s.position!.story, false));
  }, [s.position, scrollToStory]);

  // ...then, once, to a newer position from another device, if the reader hasn't moved yet
  const resumedPos = useRef(s.position);
  const remoteChecked = useRef(false);
  const { firstServerState, hasUserMoved } = store;
  useEffect(() => {
    if (!firstServerState || remoteChecked.current) return;
    remoteChecked.current = true;
    if (startTop.current) return; // new stories on top win over a position from another device
    const remote = firstServerState.position;
    if (!remote || !visible.some((x) => x.id === remote.story)) return;
    if (!shouldApplyRemotePosition({ userMoved: hasUserMoved(), resumed: resumedPos.current, remote })) return;
    scrollToStory(remote.story, false);
    requestAnimationFrame(() => jumpToSlide(remote.story, remote.slide, false));
  }, [firstServerState, hasUserMoved, visible, scrollToStory, jumpToSlide]);

  const openStory = useCallback(
    (id: string, slide?: number) => {
      setOverlay(null);
      if (filter && !visible.some((x) => x.id === id)) setFilter(null);
      setTimeout(() => {
        scrollToStory(id);
        if (slide !== undefined) setTimeout(() => jumpToSlide(id, slide), 350);
      }, 60);
    },
    [filter, visible, scrollToStory, jumpToSlide],
  );

  // keyboard: up/down (or j/k) between stories, left/right (or h/l) within a story
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // not while a sheet or overlay is open (including a story's own self-check sheet), nor while typing
      if (overlay || menuOpen || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select') || document.querySelector('[role="dialog"]')) return;
      const i = visible.findIndex((x) => x.id === active);
      const k = e.key;
      if (k === 'ArrowDown' || k === 'j') {
        e.preventDefault();
        if (visible[i + 1]) scrollToStory(visible[i + 1].id);
      } else if (k === 'ArrowUp' || k === 'k') {
        e.preventDefault();
        if (visible[i - 1]) scrollToStory(visible[i - 1].id);
      } else if (k === 'ArrowRight' || k === 'l') {
        e.preventDefault();
        navs.current[active]?.next();
      } else if (k === 'ArrowLeft' || k === 'h') {
        e.preventDefault();
        navs.current[active]?.prev();
      } else if (k === 'b' || k === 'o' || k === 'm') {
        const st = visible[i];
        if (!st) return;
        e.preventDefault();
        if (k === 'b') toggleBookmark(st.id);
        else if (k === 'o') setOverlay({ k: 'reader', story: st });
        else {
          const at = st.slides.findIndex((x) => x.kind === 'mindmap');
          if (at >= 0) navs.current[st.id]?.goTo(at);
        }
      } else if (k === '?') {
        e.preventDefault();
        setOverlay({ k: 'keys' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay, menuOpen, visible, active, scrollToStory, toggleBookmark]);

  const storyOf = useCallback((id: string) => allStories.find((x) => x.id === id) ?? null, [allStories]);

  const lv = levelOf(s.xp);
  const streak = s.streak;
  const close = useCallback(() => setOverlay(null), []);
  // Feedback is saved with where the owner was: the story and slide on screen.
  const activeStory = visible.find((x) => x.id === active);
  const slideIndex = activeStory ? s.slidePos[activeStory.id] || 0 : undefined;
  // On a company page (owner, 2026-12-12) the note is about that page, not the story behind it.
  const fromCompany = overlay?.k === 'feedback' ? overlay.from : undefined;
  const companySlug = overlay?.k === 'company' ? overlay.slug : fromCompany;
  const section = overlay?.k === 'feedback' ? overlay.section : undefined;
  const feedbackContext = fromCompany ? { screen: `company:${fromCompany}`, ...(section ? { section } : {}) } : {
    screen: filter ? `feed:${filter}` : 'feed',
    storyId: activeStory?.id,
    slideId: activeStory && slideIndex !== undefined ? activeStory.slides[slideIndex]?.id : undefined,
    slideIndex,
    theme: activeStory?.theme,
  };


  // Glass D1: the strip and the duckling take the paper of the story on screen (light or dark glass,
  // tinted with its hue); with no story on screen they use the palette chrome.
  const tint = useMemo(() => {
    if (!activeStory) return CHROME_TINT;
    const t = themeStyle(activeStory.theme);
    return tintOf(t['--paper'], t['--ink']);
  }, [activeStory]);
  const goHome = useCallback(() => {
    setMenuOpen(false);
    setOverlay(null);
    feed.current?.scrollTo({ top: 0, behavior: scrollBehavior(true) });
  }, []);
  const openFromMenu = useCallback((o: Overlay) => {
    setMenuOpen(false);
    setOverlay(o);
  }, []);
  const chrome: ChromeApi = useMemo(
    () => ({
      streak,
      xp: s.xp,
      level: lv,
      menuOpen,
      openMenu: () => {
        markMenuSeen();
        setMenuOpen((o) => !o);
      },
      openProfile: () => openFromMenu({ k: 'profile' }),
      goHome,
    }),
    [streak, s.xp, lv, menuOpen, openFromMenu, goHome],
  );
  // What sits under the strip on a phone (the lane, filter and offline tags, the stale-run note): the story
  // starts below it, so it never covers the progress bar or the company chip.
  const app = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const set = () => app.current?.style.setProperty('--under-h', `${under.current?.offsetHeight ? under.current.offsetHeight + 6 : 0}px`);
    set();
    if (!under.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(set);
    ro.observe(under.current);
    return () => ro.disconnect();
  });
  const tags = (inStrip: boolean) =>
    audit ? null : (
      <Tags
        lane={lane}
        onClearLane={() => setLane(null)}
        filter={filter}
        filterName={filter ? companyBySlug(filter)?.name : undefined}
        onClearFilter={() => setFilter(null)}
        offline={offline}
        inStrip={inStrip}
        tint={tint}
      />
    );

  return (
    <ChromeProvider value={chrome}>
    <div className="app" ref={app}>
      <a href="#feed" className="skip">Skip to feed</a>
      <Strip tint={tint} tags={wide ? tags(true) : undefined} />
      <div className="under-strip" ref={under}>
        {!wide && tags(false)}
        {stale && !audit && <StaleBanner message={stale} className={`glass ${tintClass(tint)}`} style={tintStyle(tint)} />}
      </div>

      <main id="feed" className="feed" ref={feed} tabIndex={-1}>
        {visible.map((st, i) => (
          <div className="feed-item" data-id={st.id} key={st.id}>
            {/* only the stories near the one on screen are drawn; the rest are empty, same-height placeholders */}
            {Math.abs(i - activeIndex) <= FEED_WINDOW && <StoryView
              story={st}
              active={active === st.id && !overlay && !welcome && !menuOpen}
              initialSlide={s.slidePos[st.id] || 0}
              onCompany={(slug) => setOverlay({ k: 'company', slug })}
              onRead={(story) => setOverlay({ k: 'reader', story })}
              registerNav={registerNav}
              openStory={(id) => openStory(id, 0)}
              storyOf={storyOf}
            />}
          </div>
        ))}
        <div className="feed-end feed-item">
          <p>You're caught up. New stories land at 8 a.m. and 6 p.m. Pacific.</p>
          {owner && (
            <button className="pill" onClick={() => setOverlay({ k: 'submit' })}>
              Add a source for the next run
            </button>
          )}
        </div>
      </main>

      {/* sits under every sheet (z-index), so the story's own self-check sheet covers it too; bottom left, in the footer row */}
      <FeedbackButton hidden={!!overlay || welcome || menuOpen} className={`fb-fab glass ${tintClass(tint)}`} style={tintStyle(tint)} onOpen={() => setOverlay({ k: 'feedback' })} />
      {/* company pages get their own duckling, above the page (owner, 2026-12-12) */}
      {overlay?.k === 'company' && !menuOpen && <FeedbackButton hidden={false} className={`fb-fab on-page glass ${tintClass(CHROME_TINT)}`} style={tintStyle(CHROME_TINT)} onOpen={() => setOverlay({ k: 'feedback', from: overlay.slug, section: sectionInView(document.querySelector<HTMLElement>('.cpage-scroll')) })} />}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.big ? ' big' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>

      {companySlug && <CompanyPage slug={companySlug} stories={allStories} onClose={close} onOpenStory={(id) => openStory(id)} />}
      {overlay?.k === 'reader' && <ReaderSheet story={overlay.story} onClose={close} />}
      {overlay?.k === 'keys' && <ShortcutSheet onClose={close} />}
      {welcome && (
        <Welcome
          name={viewerName}
          onStart={() => {
            markWelcomed();
            setWelcome(false);
          }}
        />
      )}
      {overlay?.k === 'submit' && owner && <SubmitSheet onClose={close} onOpenStory={(id) => loadUser().then(() => openStory(id, 0))} />}
      {overlay?.k === 'cost' && owner && <CostSheet onClose={close} />}
      {overlay?.k === 'testers' && owner && <TestersSheet onClose={close} />}
      {overlay?.k === 'feedback' && <FeedbackSheet context={feedbackContext} onClose={fromCompany ? () => setOverlay({ k: 'company', slug: fromCompany }) : close} />}
      {overlay?.k === 'profile' && <ProfileSheet stories={allStories} onClose={close} onOpenStory={openStory} onOpenCost={owner ? () => setOverlay({ k: 'cost' }) : undefined} onOpenTesters={owner ? () => setOverlay({ k: 'testers' }) : undefined} />}
      {overlay?.k === 'companies' && (
        <CompaniesPage filter={filter} setFilter={setFilter} onOpen={(slug) => setOverlay({ k: 'company', slug })} onClose={close} />
      )}
      {menuOpen && (
        <Menu
          owner={owner}
          lane={lane}
          setLane={setLane}
          // over a chrome page the menu is chrome glass; over the feed it follows the story
          tint={overlay ? CHROME_TINT : tint}
          wide={wide}
          onClose={() => setMenuOpen(false)}
          onFeed={goHome}
          onCompanies={() => openFromMenu({ k: 'companies' })}
          onProfile={() => openFromMenu({ k: 'profile' })}
          onAdd={() => openFromMenu({ k: 'submit' })}
          onCost={() => openFromMenu({ k: 'cost' })}
          onTesters={() => openFromMenu({ k: 'testers' })}
        />
      )}
    </div>
    </ChromeProvider>
  );
}
