// Glass chrome, direction D1 in Midnight Volt (docs/superpowers/plans/2026-12-12-glass-d1-midnight-volt.md,
// research/liquid-glass-mockups/index.html): a thin glass strip at the top with the app name, a streak chip
// that opens Profile and a menu button; the menu (a panel on a phone, a dropdown on a computer); the lane and
// filter tags; and the full chrome pages (Companies, Profile) that share the strip with a Back button.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, Check, List, MagnifyingGlass, Sliders, SquaresFour, X } from '@phosphor-icons/react';
import { useDialog } from '../dialog';
import { COMPANIES } from '../data/companies';
import { Logo } from './Logo';
import type { Lane } from '../api';
import { parseColor } from '../../../tools/color.mjs';

/** Light or dark glass, and the hue it is tinted with (the paper under it, or the palette chrome). */
export type Tint = { band: 'light' | 'dark'; hue: number };
export const CHROME_TINT: Tint = { band: 'dark', hue: 275 };

/**
 * The glass over a story takes the story's paper: light glass over a light paper, dark over a dark one,
 * tinted with the paper's hue. `paper` and `ink` are the theme's own colours (theme.ts).
 */
export function tintOf(paper: string | undefined, ink: string | undefined): Tint {
  const m = /oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)/.exec(paper || '');
  const lp = m ? parseFloat(m[1]!) : NaN;
  const li = /oklch\(\s*([\d.]+)%?/.exec(ink || '');
  let light: boolean;
  if (!Number.isNaN(lp) && li) light = lp > parseFloat(li[1]!);
  else {
    // not an oklch token: compare luminance
    const p = parseColor(paper), k = parseColor(ink);
    const y = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    light = !!p && !!k && y(p) > y(k);
  }
  const hue = m && parseFloat(m[2]!) > 0.004 ? Math.round(parseFloat(m[3]!)) : light ? 88 : 260;
  return { band: light ? 'light' : 'dark', hue };
}
export const tintClass = (t: Tint) => `band-${t.band}`;
export const tintStyle = (t: Tint) => ({ ['--hb' as string]: String(t.hue) }) as CSSProperties;

/** What the strip and the menu need from the app; the pages read it so they draw the same strip. */
export type ChromeApi = {
  streak: number;
  /** stories finished on this device or account */
  read: number;
  menuOpen: boolean;
  openMenu: () => void;
  goHome: () => void;
  lane: Lane | null;
  setLane: (l: Lane | null) => void;
  openCompanies: () => void;
  /** a chrome page (Companies, Profile) is open: the bar drops the feed buttons */
  page?: boolean;
};
const noop = () => {};
const ChromeCtx = createContext<ChromeApi>({ streak: 0, read: 0, menuOpen: false, openMenu: noop, goHome: noop, lane: null, setLane: noop, openCompanies: noop });
export const ChromeProvider = ChromeCtx.Provider;
export const useChrome = () => useContext(ChromeCtx);

/** true on a computer-sized window (the menu becomes a dropdown, the tags move into the strip). */
export function useWide(): boolean {
  const q = '(min-width: 769px)';
  const get = () => typeof matchMedia === 'function' && matchMedia(q).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return wide;
}

/** Quick's mark: a smiling television in aqua (owner, 2026-12-29). Drawn inline so it takes no request. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg className="strip-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M12 8.5L9 3.5M20 8.5l3-5" stroke="var(--signal)" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="9" cy="3.2" r="1.7" fill="var(--signal)" />
      <circle cx="23" cy="3.2" r="1.7" fill="var(--signal)" />
      <rect x="3.5" y="8" width="25" height="18.5" rx="6.5" fill="var(--signal)" />
      <rect x="7.5" y="11.5" width="17" height="11.5" rx="4" fill="var(--chrome)" />
      <circle cx="13" cy="16.4" r="1.4" fill="var(--signal)" />
      <circle cx="19" cy="16.4" r="1.4" fill="var(--signal)" />
      <path d="M13.6 19.4c1.4 1.4 3.4 1.4 4.8 0" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <rect x="8.5" y="26" width="3.5" height="2.8" rx="1.2" fill="var(--signal)" />
      <rect x="20" y="26" width="3.5" height="2.8" rx="1.2" fill="var(--signal)" />
    </svg>
  );
}

export const APP_NAME = 'Quick';

const LANE_NAME: Record<Lane, string> = { company: 'Companies', blog: 'Blogs', research: 'Research' };
const LANES: [Lane | null, string][] = [
  [null, 'Everything'],
  ['company', 'Companies'],
  ['blog', 'Blogs'],
  ['research', 'Research'],
];

/** The filter list under the filter button: Everything, Companies, Blogs, Research (owner, 2026-12-29). */
function FilterList({ lane, setLane, onClose }: { lane: Lane | null; setLane: (l: Lane | null) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  return (
    <div className="filter-scrim" onClick={onClose}>
      <div className="filter-list" role="dialog" aria-modal="true" aria-label="Show" tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        {LANES.map(([l, label]) => (
          <button
            type="button"
            key={label}
            role="menuitemradio"
            aria-checked={lane === l}
            className={lane === l ? 'on' : ''}
            onClick={() => {
              setLane(l);
              onClose();
            }}
          >
            <span>{label}</span>
            {lane === l && <Check size={18} weight="bold" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The top bar: the TV and "Quick", the filter button, the All companies button and the menu (owner, 2026-12-29:
 * fewer icons on top). `back`: on a chrome page, Back replaces the mark at the left and the feed buttons go.
 * `tags`: the company and offline tags, drawn inside the bar on a computer. `inert`: a picture of the bar.
 */
export function Strip({ back, tint = CHROME_TINT, tags, inert, className = '' }: { back?: { label: string; onClick: () => void }; tint?: Tint; tags?: ReactNode; inert?: boolean; className?: string }) {
  const { menuOpen, openMenu, goHome, lane, setLane, openCompanies, page } = useChrome();
  const [filterOpen, setFilterOpen] = useState(false);
  const feedButtons = !back && !page;
  return (
    <header className={`strip ${tintClass(tint)} ${className}`} style={tintStyle(tint)} {...(inert ? { inert: '', 'aria-hidden': true } : {})}>
      {back ? (
        <button type="button" className="strip-back" onClick={back.onClick} aria-label={back.label}>
          <ArrowLeft size={18} weight="bold" aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" className="strip-brand" onClick={goHome} aria-label={`${APP_NAME}: jump to the newest story`}>
        {!back && <Mark />}
        <b>{APP_NAME}</b>
      </button>
      {tags}
      <span className="strip-gap" />
      {feedButtons && (
        <>
          <button
            type="button"
            className={`strip-filter${lane ? ' on' : ''}`}
            onClick={() => setFilterOpen((o) => !o)}
            aria-label={lane ? `Filter: ${LANE_NAME[lane]} only` : 'Filter: everything'}
            aria-haspopup="dialog"
            aria-expanded={filterOpen}
          >
            <Sliders size={20} weight="bold" aria-hidden="true" />
            {lane && <span>{LANE_NAME[lane]}</span>}
          </button>
          <button type="button" className="strip-cos" onClick={openCompanies} aria-label="All companies">
            <SquaresFour size={20} weight="bold" aria-hidden="true" />
          </button>
        </>
      )}
      <button type="button" className={`strip-menu${menuOpen ? ' open' : ''}`} onClick={openMenu} aria-label={menuOpen ? 'Close the menu' : 'Menu: streak and stories read'} aria-haspopup="dialog" aria-expanded={menuOpen}>
        {menuOpen ? <X size={20} weight="bold" aria-hidden="true" /> : <List size={22} aria-hidden="true" />}
      </button>
      {filterOpen && !inert && <FilterList lane={lane} setLane={setLane} onClose={() => setFilterOpen(false)} />}
    </header>
  );
}

/** "Netflix only ×", "Offline": a company filter or the offline note, one tap to clear. The lane shows on the filter button. */
export function Tags({ filter, filterName, onClearFilter, offline, inStrip, tint }: { filter: string | null; filterName?: string; onClearFilter: () => void; offline: boolean; inStrip: boolean; tint: Tint }) {
  if (!filter && !offline) return null;
  const cls = inStrip ? 'gtag in' : `gtag ${tintClass(tint)}`;
  const st = inStrip ? undefined : tintStyle(tint);
  const items = (
    <>
      {filter && (
        <span className={cls} style={st}>
          <Logo slug={filter} size={14} />
          <span>{filterName ?? filter} only</span>
          <button type="button" className="gtag-x" onClick={onClearFilter} aria-label={`Clear the ${filterName ?? filter} filter`}>
            <X size={12} weight="bold" aria-hidden="true" />
          </button>
        </span>
      )}
      {offline && (
        <span className={`${cls} offline-chip`} style={st} title="Showing the stories saved in the app">
          Offline
        </span>
      )}
    </>
  );
  return inStrip ? <span className="gtags-in">{items}</span> : <div className="gtags" role="status" aria-live="polite">{items}</div>;
}

export type MenuProps = {
  owner: boolean;
  wide: boolean;
  onClose: () => void;
  onFeed: () => void;
  onProfile: () => void;
  onAdd: () => void;
  onCost: () => void;
  onTesters: () => void;
};

/**
 * The menu: your day streak and stories read, nothing else (owner, 2026-12-28), and no icons (2026-12-29).
 * The owner also gets Add to library, Spending and Beta testers under them.
 */
export function Menu({ owner, wide, onClose, onFeed, onProfile, onAdd, onCost, onTesters }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  const { streak, read } = useChrome();
  return (
    <div className={`menu-scrim${wide ? ' wide' : ''}`} onClick={onClose}>
      <div className={`menu${wide ? ' menu-drop' : ''}`} role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        {!wide && (
          <div className="menu-head">
            <button type="button" className="strip-brand" onClick={onFeed} aria-label={`${APP_NAME}: jump to the newest story`}>
              <Mark />
              <b>{APP_NAME}</b>
            </button>
            <span className="strip-gap" />
            <button type="button" className="strip-menu open" onClick={onClose} aria-label="Close the menu">
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
        <section className="menu-stats" aria-label="Your reading">
          <button type="button" className="menu-stat streak" onClick={onProfile} aria-label={`${streak} day streak. Open your progress`}>
            <b>{streak}</b>
            <span>day streak</span>
          </button>
          <button type="button" className="menu-stat" onClick={onProfile} aria-label={`${read} stories read. Open your progress`}>
            <b>{read}</b>
            <span>{read === 1 ? 'story read' : 'stories read'}</span>
          </button>
        </section>
        {owner && (
          <div className="menu-rows" aria-label="Owner">
            <button type="button" className="menu-row" onClick={onAdd}>Add to library</button>
            <button type="button" className="menu-row" onClick={onCost}>Spending this month</button>
            <button type="button" className="menu-row" onClick={onTesters}>Beta testers</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A full chrome page (Profile, Companies): the strip with Back at the top, the page scrolling under it. */
export function Page({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  const chrome = useChrome();
  return (
    <div className={`gpage ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <ChromeCtx.Provider value={{ ...chrome, page: true }}>
        <Strip back={{ label: 'Back to the feed', onClick: onClose }} />
      </ChromeCtx.Provider>
      <div className="gpage-scroll">
        <h1 className="gpage-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}

/** All companies, a full page from the 4-block button: search, then a round logo tile per company; a tap opens its page. */
export function CompaniesPage({ onOpen, onClose, current }: { onOpen: (s: string) => void; onClose: () => void; current?: string | null }) {
  const [q, setQ] = useState('');
  const all = useMemo(() => COMPANIES.filter((c) => !c.links.some((l) => l.label === '_publisher')), []);
  const shown = q.trim() ? all.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())) : all;
  return (
    <Page title="All companies" onClose={onClose} className="companies-page">
      <label className="gfield">
        <MagnifyingGlass size={18} aria-hidden="true" />
        <span className="sr-only">Search companies</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${all.length} companies`} autoComplete="off" />
      </label>
      <ul className="co-grid">
        {shown.map((c) => (
          <li key={c.slug}>
            <button className={`co-tile${current === c.slug ? ' on' : ''}`} onClick={() => onOpen(c.slug)} aria-label={`About ${c.name}: its posts and coverage`}>
              <span className="co-mark" aria-hidden="true"><Logo slug={c.slug} size={34} /></span>
              <span>{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="empty">No company matches “{q.trim()}”.</p>}
    </Page>
  );
}
