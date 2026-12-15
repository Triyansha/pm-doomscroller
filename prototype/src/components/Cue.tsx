import type { Icon } from '@phosphor-icons/react';
import {
  ShoppingCart, Megaphone, Scales, ShieldCheck, TrendUp, TrendDown, UsersThree, Robot, CurrencyDollar, LockSimple,
  Lightning, Target, Compass, Eye, Handshake, Clock, MapTrifold, Database, Gauge, Warning, Gift, Storefront, Car,
  FilmSlate, MagnifyingGlass, Brain, Plug, Cards, Crown, Ticket, Flask, ChatCircleText, Tag, Barricade, Door, PuzzlePiece,
  Rocket, Anchor, Funnel, Sliders, Question, Trophy, Globe, Buildings, Code, Heart, XCircle,
} from '@phosphor-icons/react';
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

// The thing to remember, plus an optional quote or side-by-side numbers.
export function CueBlock({ slide }: { slide: TextSlide }) {
  return (
    <>
      {slide.compare && (
        <div className="cue-compare" role="group" aria-label={`${slide.compare.a.label}: ${slide.compare.a.value}; ${slide.compare.b.label}: ${slide.compare.b.value}`}>
          {[slide.compare.a, slide.compare.b].map((c, i) => (
            <div key={i} className={`cmp cmp-${i}`}>
              <span className="cmp-v">{c.value}</span>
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
