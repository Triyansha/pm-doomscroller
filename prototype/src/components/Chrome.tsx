// Glass chrome, direction D1 in Midnight Volt (docs/superpowers/plans/2026-12-12-glass-d1-midnight-volt.md,
// research/liquid-glass-mockups/index.html): a thin glass strip at the top with the app name, a streak chip
// that opens Profile and a menu button; the menu (a panel on a phone, a dropdown on a computer); the lane and
// filter tags; and the full chrome pages (Companies, Profile) that share the strip with a Back button.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ArrowUp, CaretRight, Coins, Flame, Funnel, Lightning, List, MagnifyingGlass, Microphone, Plus, SquaresFour, UsersThree, X, ArrowsDownUp } from '@phosphor-icons/react';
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
  xp: number;
  level: { name: string; pct: number; next?: { name: string; xp: number } | null };
  menuOpen: boolean;
  openMenu: () => void;
  openProfile: () => void;
  goHome: () => void;
};
const noop = () => {};
const ChromeCtx = createContext<ChromeApi>({ streak: 0, xp: 0, level: { name: '', pct: 0 }, menuOpen: false, openMenu: noop, openProfile: noop, goHome: noop });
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

function Mark({ size = 22 }: { size?: number }) {
  return <img className="strip-mark" src="/favicon.svg" alt="" width={size} height={size} />;
}

export function StreakChip({ onClick }: { onClick?: () => void }) {
  const { streak, xp, level, openProfile } = useChrome();
  return (
    <button type="button" className="strip-streak" onClick={onClick ?? openProfile} aria-label={`Progress: ${streak} day streak, ${xp} xp, level ${level.name}. Open your profile`}>
      <Flame size={16} weight="fill" className="flame" aria-hidden="true" />
      <span>{streak}</span>
      <span className="ring" style={{ ['--p' as string]: level.pct }} aria-hidden="true" />
    </button>
  );
}

/**
 * The top strip. `back`: on a chrome page, Back replaces the mark at the left. `tags`: the lane and filter
 * tags, drawn inside the strip on a computer. `inert`: a picture of the strip (behind the welcome).
 * `onAsk`: the owner's mic, left of the menu (ask by voice, AskSheet.tsx); no mic without it.
 */
export function Strip({ back, tint = CHROME_TINT, tags, inert, className = '', onAsk }: { back?: { label: string; onClick: () => void }; tint?: Tint; tags?: ReactNode; inert?: boolean; className?: string; onAsk?: () => void }) {
  const { menuOpen, openMenu, goHome } = useChrome();
  return (
    <header className={`strip glass ${tintClass(tint)} ${className}`} style={tintStyle(tint)} {...(inert ? { inert: '', 'aria-hidden': true } : {})}>
      {back ? (
        <button type="button" className="strip-back" onClick={back.onClick} aria-label={back.label}>
          <ArrowLeft size={18} weight="bold" aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" className="strip-brand" onClick={goHome} aria-label="PM Doomscroller: jump to the newest story">
        {!back && <Mark />}
        <b>PM Doomscroller</b>
      </button>
      {tags}
      <span className="strip-gap" />
      <StreakChip />
      {onAsk && (
        <button type="button" className="strip-ask" onClick={onAsk} aria-label="Ask for a story" aria-haspopup="dialog">
          <Microphone size={20} aria-hidden="true" />
        </button>
      )}
      <button type="button" className={`strip-menu${menuOpen ? ' open' : ''}`} onClick={openMenu} aria-label={menuOpen ? 'Close the menu' : 'Menu'} aria-haspopup="dialog" aria-expanded={menuOpen}>
        {menuOpen ? <X size={20} weight="bold" aria-hidden="true" /> : <List size={22} aria-hidden="true" />}
      </button>
    </header>
  );
}

const LANE_NAME: Record<Lane, string> = { company: 'Companies', blog: 'Blogs', research: 'Research' };

/** "Companies only ×", "Netflix only ×", "Offline": what is narrowing or feeding the feed, one tap to clear. */
export function Tags({ lane, onClearLane, filter, filterName, onClearFilter, offline, inStrip, tint }: { lane: Lane | null; onClearLane: () => void; filter: string | null; filterName?: string; onClearFilter: () => void; offline: boolean; inStrip: boolean; tint: Tint }) {
  if (!lane && !filter && !offline) return null;
  const cls = inStrip ? 'gtag in' : `gtag glass ${tintClass(tint)}`;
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
      {lane && (
        <span className={cls} style={st}>
          <span className="gtag-dot" aria-hidden="true" />
          <span>{LANE_NAME[lane]} only</span>
          <button type="button" className="gtag-x" onClick={onClearLane} aria-label={`Show everything, not just ${LANE_NAME[lane].toLowerCase()}`}>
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
  lane: Lane | null;
  setLane: (l: Lane | null) => void;
  tint: Tint;
  wide: boolean;
  onClose: () => void;
  onFeed: () => void;
  onCompanies: () => void;
  onProfile: () => void;
  onAdd: () => void;
  onCost: () => void;
  onTesters: () => void;
};

const LANES: [Lane | null, string][] = [
  [null, 'All'],
  ['company', 'Companies'],
  ['blog', 'Blogs'],
  ['research', 'Research'],
];
const KEYS: [string[], string][] = [
  [['↑', '↓'], 'Previous or next story'],
  [['←', '→'], 'Slides in a story'],
  [['M'], 'Mind map'],
  [['O'], 'Open the reader'],
  [['B'], 'Save this slide'],
  [['?'], 'All shortcuts'],
  [['Esc'], 'Close this menu'],
];
// the full list stays in the ? sheet (Sheets.tsx SHORTCUTS); the dropdown names the everyday keys

/** The menu: on a phone the strip grows down into this panel; on a computer it is a dropdown under the button. */
export function Menu({ owner, lane, setLane, tint, wide, onClose, onFeed, onCompanies, onProfile, onAdd, onCost, onTesters }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  const { streak, xp, level } = useChrome();
  const companies = useMemo(() => COMPANIES.filter((c) => !c.links.some((l) => l.label === '_publisher')).length, []);
  return (
    <div className={`menu-scrim${wide ? ' wide' : ''}`} onClick={onClose}>
      <div
        className={`menu glass thick ${tintClass(tint)}${wide ? ' menu-drop' : ''}`}
        style={tintStyle(tint)}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        {!wide && (
          <div className="menu-head">
            <button type="button" className="strip-brand" onClick={onFeed} aria-label="PM Doomscroller: jump to the newest story">
              <Mark />
              <b>PM Doomscroller</b>
            </button>
            <span className="strip-gap" />
            <StreakChip onClick={onProfile} />
            <button type="button" className="strip-menu open" onClick={onClose} aria-label="Close the menu">
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
        <button type="button" className="menu-prof" onClick={onProfile} aria-label={`Profile: ${streak} day streak, ${xp} xp, level ${level.name}`}>
          <span className="mp-stat">
            <Flame size={16} weight="fill" className="flame" aria-hidden="true" />
            <b>{streak}</b>
            <small>day streak</small>
          </span>
          <span className="mp-stat">
            <Lightning size={16} weight="fill" aria-hidden="true" />
            <b>{xp}</b>
            <small>xp</small>
          </span>
          <span className="mp-lv">
            <b>{level.name}</b>
            <span className="mp-meter" aria-hidden="true">
              <i style={{ width: `${Math.round(level.pct * 100)}%` }} />
            </span>
            <small>Profile</small>
          </span>
          <CaretRight size={16} className="menu-chev" aria-hidden="true" />
        </button>

        <p className="menu-lbl" id="menu-show">Show</p>
        <div className="menu-seg" role="group" aria-labelledby="menu-show">
          {LANES.map(([l, label]) => (
            <button type="button" key={label} className={lane === l ? 'on' : ''} aria-pressed={lane === l} onClick={() => setLane(l)}>
              {label}
            </button>
          ))}
        </div>

        <div className="menu-rows">
          <button type="button" className="menu-row" onClick={onFeed}>
            <span className="ri"><ArrowUp size={18} aria-hidden="true" /></span>
            <span className="rt">Feed<small>Jump to the newest story</small></span>
          </button>
          <button type="button" className="menu-row" onClick={onCompanies}>
            <span className="ri"><SquaresFour size={18} aria-hidden="true" /></span>
            <span className="rt">Companies<small>All {companies}, with search</small></span>
            <CaretRight size={16} className="menu-chev" aria-hidden="true" />
          </button>
          {owner && (
            <button type="button" className="menu-row add" onClick={onAdd}>
              <span className="ri"><Plus size={18} weight="bold" aria-hidden="true" /></span>
              <span className="rt">Add to library<small>A link or a PDF</small></span>
            </button>
          )}
        </div>
        {owner && (
          <>
            <p className="menu-lbl">Owner</p>
            <div className="menu-rows">
              <button type="button" className="menu-row" onClick={onCost}>
                <span className="ri"><Coins size={18} aria-hidden="true" /></span>
                <span className="rt">Spending this month</span>
                <CaretRight size={16} className="menu-chev" aria-hidden="true" />
              </button>
              <button type="button" className="menu-row" onClick={onTesters}>
                <span className="ri"><UsersThree size={18} aria-hidden="true" /></span>
                <span className="rt">Beta testers</span>
                <CaretRight size={16} className="menu-chev" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
        {wide && (
          <>
            <p className="menu-lbl">Keyboard</p>
            <dl className="menu-keys">
              {KEYS.map(([k, d]) => (
                <div key={d}>
                  <dt>{k.map((x) => <kbd key={x}>{x}</kbd>)}</dt>
                  <dd>{d}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}

/** A full chrome page (Profile, Companies): the strip with Back at the top, the page scrolling under it. */
export function Page({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  return (
    <div className={`gpage ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <Strip back={{ label: 'Back to the feed', onClick: onClose }} />
      <div className="gpage-scroll">
        <h1 className="gpage-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}

/** Companies, a full page from the menu: search, then a tile per company. A tap opens its page; the funnel filters the feed. */
export function CompaniesPage({ filter, setFilter, onOpen, onClose }: { filter: string | null; setFilter: (s: string | null) => void; onOpen: (s: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const all = useMemo(() => COMPANIES.filter((c) => !c.links.some((l) => l.label === '_publisher')), []);
  const shown = q.trim() ? all.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())) : all;
  return (
    <Page title="Companies" onClose={onClose} className="companies-page">
      <label className="gfield">
        <MagnifyingGlass size={18} aria-hidden="true" />
        <span className="sr-only">Search companies</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${all.length} companies`} autoComplete="off" />
      </label>
      <p className="gpage-lede">Tap a company for its page. The funnel shows only its stories in the feed.</p>
      <ul className="co-grid">
        {!q.trim() && (
          <li>
            <button className={`co-tile everything${filter === null ? ' on' : ''}`} onClick={() => (setFilter(null), onClose())} aria-pressed={filter === null}>
              <span className="co-mark" aria-hidden="true"><ArrowsDownUp size={18} /></span>
              <span>Everything</span>
            </button>
          </li>
        )}
        {shown.map((c) => (
          <li key={c.slug}>
            {/* the whole tile opens the company (owner, 2026-12-15); the small button narrows the feed */}
            <button className={`co-tile${filter === c.slug ? ' on' : ''}`} onClick={() => onOpen(c.slug)} aria-label={`About ${c.name}: its posts and coverage`}>
              <span className="co-mark" aria-hidden="true"><Logo slug={c.slug} size={20} /></span>
              <span>{c.name}</span>
            </button>
            <button className="co-info co-filter" onClick={() => (setFilter(c.slug), onClose())} aria-pressed={filter === c.slug} aria-label={`Filter feed to ${c.name}`}>
              <Funnel size={13} weight={filter === c.slug ? 'fill' : 'bold'} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="empty">No company matches “{q.trim()}”.</p>}
    </Page>
  );
}
