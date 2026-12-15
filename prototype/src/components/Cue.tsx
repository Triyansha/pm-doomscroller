import type { Icon } from '@phosphor-icons/react';
import {
  ShoppingCart, Megaphone, Scales, ShieldCheck, TrendUp, TrendDown, UsersThree, Robot, CurrencyDollar, LockSimple,
  Lightning, Target, Compass, Eye, Handshake, Clock, MapTrifold, Database, Gauge, Warning, Gift, Storefront, Car,
  FilmSlate, MagnifyingGlass, Brain, Plug, Cards, Crown, Ticket, Flask, ChatCircleText, Tag, Barricade, Door, PuzzlePiece,
  Rocket, Anchor, Funnel, Sliders, Question, Trophy, Globe, Buildings, Code, Heart, XCircle,
} from '@phosphor-icons/react';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { CueIcon, TextSlide } from '../types';

// No cue glyph may look like a company mark: Phosphor's Stack (three stacked rhombi) read as the Databricks
// logo on stories that never mention Databricks (owner, 2026-12-15), so 'stack' draws stacked cards.
export const CUE_ICONS: Record<CueIcon, Icon> = {
  cart: ShoppingCart, megaphone: Megaphone, scales: Scales, shield: ShieldCheck, 'trend-up': TrendUp, 'trend-down': TrendDown,
  users: UsersThree, robot: Robot, money: CurrencyDollar, lock: LockSimple, lightning: Lightning, target: Target, compass: Compass,
  eye: Eye, handshake: Handshake, clock: Clock, map: MapTrifold, database: Database, gauge: Gauge, warning: Warning, gift: Gift,
  storefront: Storefront, car: Car, film: FilmSlate, search: MagnifyingGlass, brain: Brain, plug: Plug, stack: Cards, crown: Crown,
  ticket: Ticket, flask: Flask, chat: ChatCircleText, tag: Tag, fence: Barricade, door: Door, puzzle: PuzzlePiece, rocket: Rocket,
  anchor: Anchor, funnel: Funnel, sliders: Sliders, question: Question, trophy: Trophy, globe: Globe, buildings: Buildings,
  code: Code, heart: Heart, 'x-circle': XCircle,
};

// The concept as a picture: a big duotone icon on a ring, drawn in the story's accent.
export function CueIconBadge({ icon }: { icon?: CueIcon }) {
  if (!icon) return null;
  const I = CUE_ICONS[icon];
  if (!I) return null;
  return (
    <div className="cue-icon" aria-hidden="true">
      <svg viewBox="0 0 100 100" className="cue-ring">
        <circle cx="50" cy="50" r="46" pathLength={1} />
      </svg>
      <I size={44} weight="duotone" />
    </div>
  );
}

/**
 * How wide a big figure sets, in ems of its own font, a little generous (wide display faces, tabular digits).
 * The CSS sizes .s-big and .cmp-v to min(their usual size, container width / this), so "$1,234,567,890" or
 * "102.4 Tbps" shrinks to fit the phone on one line instead of breaking mid-number (owner, 2026-12-15).
 */
export function numWidth(v: string): number {
  let w = 0;
  for (const ch of v) w += /[\s.,:;'’|!·]/.test(ch) ? 0.34 : /[MW%@]/.test(ch) ? 0.92 : /[mw]/.test(ch) ? 0.82 : /[il1Ijtf()[\]]/.test(ch) ? 0.48 : 0.64;
  return Math.max(1, Math.round(w * 100) / 100);
}
export const charsStyle = (...values: string[]) => ({ ['--chars' as string]: String(Math.max(...values.map(numWidth))) }) as CSSProperties;

/**
 * A big figure. numWidth's guess sizes it before layout; then, with the real font, a figure still wider than
 * its box gets --fix (a scale under 1) so it sits on one line whatever the theme's face. Wrapping stays the
 * last resort (overflow-wrap in styles.css) for a figure that would go below a readable size.
 */
export function FitFigure({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.setProperty('--fix', '1');
      el.style.whiteSpace = 'nowrap';
      // scrollWidth is rounded: any excess at all, even 1 px, wraps the last glyph, so aim a little under
      if (el.clientWidth && el.scrollWidth > el.clientWidth) el.style.setProperty('--fix', String(Math.max(0.5, Math.floor((0.97 * el.clientWidth / el.scrollWidth) * 1000) / 1000)));
      el.style.whiteSpace = '';
    };
    fit();
    let alive = true;
    document.fonts?.ready.then(() => alive && fit());
    // a theme's face can start loading after this mounts (ready has already resolved): measure again when it lands
    const onFonts = () => alive && fit();
    document.fonts?.addEventListener?.('loadingdone', onFonts);
    const offFonts = () => document.fonts?.removeEventListener?.('loadingdone', onFonts);
    if (typeof ResizeObserver === 'undefined' || !el.parentElement) return () => void ((alive = false), offFonts());
    // the box changes with the phone's width and with the slide's fit steps (StoryView FitInner)
    let last = el.parentElement.clientWidth;
    const ro = new ResizeObserver(() => {
      const w = el.parentElement?.clientWidth ?? 0;
      if (w !== last) (last = w), fit();
    });
    ro.observe(el.parentElement);
    const mo = new MutationObserver(() => fit());
    const slide = el.closest('.slide-inner');
    if (slide) mo.observe(slide, { attributes: true, attributeFilter: ['data-fit'] });
    return () => {
      alive = false;
      offFonts();
      ro.disconnect();
      mo.disconnect();
    };
  }, [text]);
  return (
    <span ref={ref} className={className}>
      {text}
    </span>
  );
}

// The thing to remember, plus an optional quote or side-by-side numbers.
export function CueBlock({ slide }: { slide: TextSlide }) {
  return (
    <>
      {slide.compare && (
        <div className="cue-compare" style={charsStyle(slide.compare.a.value, slide.compare.b.value)} role="group" aria-label={`${slide.compare.a.label}: ${slide.compare.a.value}; ${slide.compare.b.label}: ${slide.compare.b.value}`}>
          {[slide.compare.a, slide.compare.b].map((c, i) => (
            <div key={i} className={`cmp cmp-${i}`}>
              <FitFigure className="cmp-v" text={c.value} />
              <span className="cmp-l">{c.label}</span>
            </div>
          ))}
          <svg className="cmp-vs" viewBox="0 0 40 100" aria-hidden="true" preserveAspectRatio="none">
            <path d="M20 4 L20 96" />
          </svg>
        </div>
      )}
      {slide.quote && (
        <figure className="cue-quote">
          <blockquote>{slide.quote.text}</blockquote>
          <figcaption>{slide.quote.who}</figcaption>
        </figure>
      )}
      {slide.hook && (
        <p className="cue-hook">
          <svg viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 8 C 30 2, 60 12, 118 5" pathLength={1} />
          </svg>
          <span>{slide.hook}</span>
        </p>
      )}
    </>
  );
}
