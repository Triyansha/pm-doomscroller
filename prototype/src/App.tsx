import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { List, Plus, Flame, CurrencyDollar, Funnel, X } from '@phosphor-icons/react';
import { StoryView, type StoryNav } from './components/StoryView';
import { CompaniesMenu, CostSheet, ProfileSheet, ReaderSheet, ShortcutSheet, SubmitSheet } from './components/Sheets';
import { Logo } from './components/Logo';
import { StaleBanner } from './components/StaleBanner';
import { CompanyPage } from './components/CompanyPage';
import { fetchPrivateStories } from './api';
import { companyBySlug } from './data/companies';
import { COST_LEDGER, BUDGET } from './data/cost';
import { levelOf, useStore } from './store';
import { shouldApplyRemotePosition } from './resume';
import type { Story } from './types';

type Overlay =
  | { k: 'company'; slug: string }
  | { k: 'reader'; story: Story }
  | { k: 'submit' }
  | { k: 'cost' }
  | { k: 'profile' }
  | { k: 'companies' }
  | { k: 'keys' }
  | null;

// Personalization (prototype): rank once per session so the feed never reshuffles under your thumb.
// Unfinished > unseen > finished; companies and skills you dwell on rise; your thinnest skill gets a nudge.
function rank(stories: Story[], s: ReturnType<typeof useStore>['s']): Story[] {
  const skills = s.affinity.skill;
  const thin = Object.keys(skills).length ? Object.entries(skills).sort((a, b) => a[1] - b[1])[0]?.[0] : null;
  const score = (st: Story) => {
    let v = 0;
    if (s.doneSlides[st.id]?.length && !s.finished[st.id]) v += 50;
    if (!s.seenStories[st.id]) v += 20;
    if (s.finished[st.id]) v -= 40;
    st.subjects.forEach((c) => (v += Math.min(10, s.affinity.company[c] || 0)));
    st.competencies.forEach((c) => (v += Math.min(6, (skills[c] || 0) * 0.5)));
    if (thin && st.competencies.includes(thin as never)) v += 4;
    return v;
  };
  return [...stories].map((st, i) => ({ st, v: score(st) - i * 0.01 })).sort((a, b) => b.v - a.v).map((x) => x.st);
}

/**
 * `audit`: the ?audit=<storyId> mode (audit.ts, main.tsx): `stories` is the one pending story from
 * /api/audit/pending and the app makes no background calls of its own (no private-story poll).
 */
export default function App({ stories, offline = false, audit = false, stale }: { stories: Story[]; offline?: boolean; audit?: boolean; stale?: string }) {
  const store = useStore();
  const { s, toasts, toggleBookmark } = store;
  const [ordered] = useState(() => rank(stories, s));
  // Stories written from your PDFs after the app opened. They arrive in /api/feed as private
  // stories; the ones already in `stories` (the feed the app opened with) are not repeated. Newest
  // first, at the top of the feed, with a toast for each new one.
  const [userStories, setUserStories] = useState<Story[]>([]);
  const seenUser = useRef<Set<string>>(new Set(stories.map((x) => x.id)));
  // An hour of slack for a phone clock that runs ahead of the server's.
  const since = useRef(new Date(Date.now() - 60 * 60_000));
  const loadUser = useCallback(async () => {
    const fresh = (await fetchPrivateStories(since.current)).filter((x) => !seenUser.current.has(x.id));
    if (!fresh.length) return;
    fresh.forEach((x) => {
      seenUser.current.add(x.id);
      store.notify(`New story from your PDF: ${x.slides[0].h}`);
    });
    setUserStories((prev) => [...fresh, ...prev]);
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
  const allStories = useMemo(() => [...userStories, ...stories], [userStories, stories]);
  const [filter, setFilter] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [active, setActive] = useState<string>(() => s.position?.story && stories.some((x) => x.id === s.position!.story) ? s.position.story : ordered[0].id);
  const feed = useRef<HTMLDivElement>(null);
  const navs = useRef<Record<string, StoryNav | null>>({});
  const resumed = useRef(false);

  const visible = useMemo(
    () => (filter ? [...userStories, ...ordered].filter((x) => x.subjects.includes(filter) || x.mentions?.includes(filter) || x.source.publisherSlug === filter) : [...userStories, ...ordered]),
    [ordered, filter, userStories],
  );

  const registerNav = useCallback((id: string, nav: StoryNav | null) => {
    navs.current[id] = nav;
  }, []);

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
    if (el && feed.current) feed.current.scrollTo({ top: el.offsetTop, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // resume where you stopped
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    if (s.position) requestAnimationFrame(() => scrollToStory(s.position!.story, false));
  }, [s.position, scrollToStory]);

  // ...then, once, to a newer position from another device, if the reader hasn't moved yet
  const resumedPos = useRef(s.position);
  const remoteChecked = useRef(false);
  const { firstServerState, hasUserMoved } = store;
  useEffect(() => {
    if (!firstServerState || remoteChecked.current) return;
    remoteChecked.current = true;
    const remote = firstServerState.position;
    if (!remote || !visible.some((x) => x.id === remote.story)) return;
    if (!shouldApplyRemotePosition({ userMoved: hasUserMoved(), resumed: resumedPos.current, remote })) return;
    scrollToStory(remote.story, false);
    requestAnimationFrame(() => navs.current[remote.story]?.goTo(remote.slide, false));
  }, [firstServerState, hasUserMoved, visible, scrollToStory]);

  const openStory = useCallback(
    (id: string, slide?: number) => {
      setOverlay(null);
      if (filter && !visible.some((x) => x.id === id)) setFilter(null);
      setTimeout(() => {
        scrollToStory(id);
        if (slide !== undefined) setTimeout(() => navs.current[id]?.goTo(slide), 350);
      }, 60);
    },
    [filter, visible, scrollToStory],
  );

  // keyboard: up/down (or j/k) between stories, left/right (or h/l) within a story
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // not while a sheet or overlay is open (including a story's own self-check sheet), nor while typing
      if (overlay || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select') || document.querySelector('[role="dialog"]')) return;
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
  }, [overlay, visible, active, scrollToStory, toggleBookmark]);

  const storyOf = useCallback((id: string) => allStories.find((x) => x.id === id) ?? null, [allStories]);

  const spend = COST_LEDGER.reduce((a, r) => a + r.usd, 0);
  const lv = levelOf(s.xp);
  const streak = s.streak;
  const close = useCallback(() => setOverlay(null), []);

  return (
    <div className="app">
      <a href="#feed" className="skip">Skip to feed</a>
      <header className="bar">
        <button className="icon-btn" onClick={() => setOverlay({ k: 'companies' })} aria-label="Companies and filters">
          <List size={20} />
        </button>
        <span className="brand">PM Doomscroller</span>
        {filter && (
          <button className="chip filter-chip" onClick={() => setFilter(null)} aria-label={`Clear filter: ${companyBySlug(filter)?.name}`}>
            <Funnel size={12} aria-hidden="true" />
            <Logo slug={filter} size={14} />
            <X size={11} weight="bold" aria-hidden="true" />
          </button>
        )}
        {offline && (
          <span className="chip offline-chip" title="Showing the stories saved in the app">
            Offline
          </span>
        )}
        <span className="bar-gap" />
        <button className="bar-stat" onClick={() => setOverlay({ k: 'cost' })} aria-label={`Spend this month: $${spend.toFixed(2)} of $${BUDGET}`}>
          <CurrencyDollar size={14} weight="bold" aria-hidden="true" />
          <span>{spend.toFixed(0)}</span>
          <span className="bar-sub">/{BUDGET}</span>
        </button>
        <button className="bar-stat xp" onClick={() => setOverlay({ k: 'profile' })} aria-label={`Progress: ${streak} day streak, ${s.xp} xp, level ${lv.name}`}>
          <Flame size={14} weight="fill" aria-hidden="true" />
          <span>{streak}</span>
          <span className="ring" style={{ ['--p' as string]: lv.pct }} aria-hidden="true" />
        </button>
        <button className="icon-btn" onClick={() => setOverlay({ k: 'submit' })} aria-label="Add an article or publication">
          <Plus size={20} />
        </button>
      </header>
      {stale && !audit && <StaleBanner message={stale} />}

      <main id="feed" className="feed" ref={feed} tabIndex={-1}>
        {visible.map((st) => (
          <div className="feed-item" data-id={st.id} key={st.id}>
            <StoryView
              story={st}
              active={active === st.id && !overlay}
              initialSlide={s.slidePos[st.id] || 0}
              onCompany={(slug) => setOverlay({ k: 'company', slug })}
              onRead={(story) => setOverlay({ k: 'reader', story })}
              registerNav={registerNav}
              openStory={(id) => openStory(id, 0)}
              storyOf={storyOf}
            />
          </div>
        ))}
        <div className="feed-end feed-item">
          <p>You're caught up. New stories land at 8 a.m. and 6 p.m. Pacific.</p>
          <button className="pill" onClick={() => setOverlay({ k: 'submit' })}>
            Add a source for the next run
          </button>
        </div>
      </main>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.big ? ' big' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>

      {overlay?.k === 'company' && <CompanyPage slug={overlay.slug} stories={allStories} onClose={close} onOpenStory={(id) => openStory(id)} />}
      {overlay?.k === 'reader' && <ReaderSheet story={overlay.story} onClose={close} />}
      {overlay?.k === 'keys' && <ShortcutSheet onClose={close} />}
      {overlay?.k === 'submit' && <SubmitSheet onClose={close} onOpenStory={(id) => loadUser().then(() => openStory(id, 0))} />}
      {overlay?.k === 'cost' && <CostSheet onClose={close} />}
      {overlay?.k === 'profile' && <ProfileSheet stories={allStories} onClose={close} onOpenStory={openStory} />}
      {overlay?.k === 'companies' && (
        <CompaniesMenu filter={filter} setFilter={setFilter} onOpen={(slug) => setOverlay({ k: 'company', slug })} onClose={close} />
      )}
    </div>
  );
}
