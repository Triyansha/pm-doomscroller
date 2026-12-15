import { useId, type ReactNode } from 'react';
import { byPrice, splitRows, togetherShare, type BusinessBet, type BusinessDiagram, type BusinessMapGroup, type BusinessModel as Model, type BusinessRow, type BusinessStat, type Tag } from '../../../shared/business';
import { ArrowSquareOut } from '@phosphor-icons/react';
import { SI_LOGOS } from '../data/business.generated';
import { companyBySlug } from '../data/companies';
import { Logo } from './Logo';

// The business-model section at the top of a company page, as approved in round 3 of the mockups
// (research/business-model-mockups/round-3.html, owner 2026-12-12). Data: library/business/<slug>.json,
// bundled by tools/build-companies.mjs, so it renders offline. Layers: who they are and how they make money,
// the ranked lines (top rows open, the rest folded), then the quarter, the money map, bets and sources.
// Every section carries data-sec, so the feedback duckling can save the section in view.

export type StoryLinkProps = {
  /** How many of these story ids are on the page's timeline. */
  count: (ids: string[]) => number;
  /** Filter the timeline to these stories and scroll to it. */
  onSee: (ids: string[], label: string, line: string) => void;
  /** The line the timeline is filtered to, highlighted. */
  active?: string;
};

/** The section the reader is looking at: the last [data-sec] whose top is above 35% of the scroller. */
export function sectionInView(scroller: HTMLElement | null): string | undefined {
  if (!scroller) return undefined;
  const all = [...scroller.querySelectorAll<HTMLElement>('[data-sec]')];
  if (!all.length) return undefined;
  const box = scroller.getBoundingClientRect();
  const line = box.top + scroller.clientHeight * 0.35;
  let name = all[0]!.dataset.sec;
  for (const s of all) if (s.getBoundingClientRect().top <= line) name = s.dataset.sec;
  return name;
}

// ---------- marks ----------
const Chev = () => (
  <svg className="bm-chev" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const GLYPH: Record<string, ReactNode> = {
  up: <path d="M6 2l4 6H2z" fill="currentColor" />,
  down: <path d="M6 10L2 4h8z" fill="currentColor" />,
  new: <path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />,
  shut: <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />,
  price: (
    <>
      <path d="M2 2h4.5L10 5.5 5.5 10 2 6.5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="4.3" cy="4.3" r="0.9" fill="currentColor" />
    </>
  ),
  bet: <circle cx="6" cy="6" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  fund: (
    <>
      <rect x="1.5" y="3" width="9" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="6" cy="6" r="1.3" fill="currentColor" />
    </>
  ),
  feeds: <path d="M1.5 6h8M6.5 3l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />,
};
GLYPH.grow = GLYPH.up;
const Glyph = ({ k }: { k: string }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    {GLYPH[k]}
  </svg>
);
export const QUARTER_LABEL: Record<string, { cls: string; label: string }> = {
  up: { cls: 'up', label: 'Share up' },
  down: { cls: '', label: 'Share down' },
  new: { cls: '', label: 'Launched' },
  price: { cls: '', label: 'Price change' },
  bet: { cls: 'bet', label: 'Bet update' },
  shut: { cls: '', label: 'Shut down' },
  fund: { cls: '', label: 'Funding' },
  grow: { cls: 'up', label: 'Growing' },
};

const monogram = (name: string) => {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0]![0]! + w[1]![0]! : (w[0] ?? '?').slice(0, 2)).replace(/^(.)(.)$/, (_, a: string, b: string) => a.toUpperCase() + b.toLowerCase());
};

/** A logo tile: the Simple Icons mark when the model names one we bundled, else a monogram. Decorative. */
export function Tile({ logo, mono, name, size = 32, company }: { logo?: string; mono?: string; name: string; size?: 20 | 32 | 44; company?: string }) {
  const si = logo?.startsWith('si:') ? SI_LOGOS[logo.slice(3)] : undefined;
  const cls = `bm-tile${size === 32 ? '' : ` t${size}`}`;
  if (si) {
    return (
      <span className={cls} aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d={si.path} />
        </svg>
      </span>
    );
  }
  // the company itself: its mark from the app's own logo corpus, when it has one
  if (company) {
    return (
      <span className={cls} aria-hidden="true">
        <Logo slug={company} size={size === 44 ? 24 : 18} />
      </span>
    );
  }
  return (
    <span className={`${cls} mono`} aria-hidden="true">
      {mono ?? monogram(name)}
    </span>
  );
}

function StoryLink({ ids, label, line, links }: { ids: string[]; label: string; line: string; links: StoryLinkProps }) {
  const n = links.count(ids);
  if (!n) return <span className="bm-slink none">No stories yet</span>;
  return (
    <button type="button" className="bm-slink" onClick={() => links.onSee(ids, label, line)} aria-label={`See ${n} ${n === 1 ? 'story' : 'stories'} about ${label}`}>
      See {n} {n === 1 ? 'story' : 'stories'}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

const Details = ({ list }: { list: { k: string; v: string; tone?: 'up' | 'down' }[] }) =>
  list.length ? (
    <dl className="bm-kv">
      {list.map((d) => (
        <div key={d.k + d.v}>
          <dt>{d.k}</dt>
          <dd className={d.tone === 'up' ? 'up' : undefined}>{d.v}</dd>
        </div>
      ))}
    </dl>
  ) : null;

export const shareText = (s: number) => (s === 0 ? '0%' : s < 1 ? '<1%' : `~${Math.round(s)}%`);

// ---------- rows ----------
function Row({ r, priv, links }: { r: BusinessRow; priv: boolean; links: StoryLinkProps }) {
  const sun = r.state?.kind === 'sunsetting';
  const shut = r.state?.kind === 'shut';
  const cls = `bm-row${sun ? ' sun' : ''}${shut ? ' shut' : ''}${links.active === r.id ? ' on' : ''}`;
  return (
    <details className={cls} data-line={r.id}>
      <summary>
        <Tile logo={r.logo} mono={r.mono} name={r.name} />
        <span className="bm-row-name">{r.name}</span>
        {priv || r.share === undefined ? (
          <span className="bm-row-sh">
            {r.price?.amount ?? 'Not published'}
            {r.price && <small>{r.price.unit}</small>}
          </span>
        ) : (
          <span className="bm-row-sh">{shareText(r.share)}</span>
        )}
        <Chev />
        {!priv && r.share !== undefined && (
          <span className="bm-row-bar" aria-hidden="true">
            <i className={sun ? 'hatch' : undefined} style={{ width: `${Math.min(100, Math.max(r.share, 0.6))}%` }} />
          </span>
        )}
        {r.state && (
          <span className="bm-row-state">
            <span className={`bm-state${shut ? ' plain' : ''}`}>{r.state.label}</span>
          </span>
        )}
        <span className="bm-row-t">{r.text}</span>
      </summary>
      <div className="bm-row-more">
        {r.inside && (
          <div className="bm-inside">
            {r.inside.map((x) => (
              <span key={x.name}>
                <Tile logo={x.logo} mono={x.mono} name={x.name} size={20} />
                {x.name}
              </span>
            ))}
          </div>
        )}
        <Details list={r.details} />
        <StoryLink ids={r.storyIds} label={r.name} line={r.id} links={links} />
      </div>
    </details>
  );
}

function Bet({ b, links }: { b: BusinessBet; links: StoryLinkProps }) {
  return (
    <details className={`bm-row${links.active === b.id ? ' on' : ''}`} data-line={b.id}>
      <summary>
        <Tile logo={b.logo} mono={b.mono} name={b.name} />
        <span className="bm-row-name">{b.name}</span>
        <span className="bm-row-sh">
          <small>{b.stage}</small>
        </span>
        <Chev />
        <span className="bm-row-t">{b.text}</span>
      </summary>
      <div className="bm-row-more">
        <p className="bm-bet-why">
          <b>Why we call it a bet.</b> {b.why}
        </p>
        <Details list={[{ k: 'Charges', v: b.charges }]} />
        <StoryLink ids={b.storyIds} label={b.name} line={b.id} links={links} />
      </div>
    </details>
  );
}

// ---------- tags and numbers ----------
const TAG_LABEL: Record<Tag, string> = { filing: 'Filing', company: 'Company', investor: 'Investor', estimate: 'Estimate' };
const TAG_CLS: Record<Tag, string> = { filing: 'rep', company: '', investor: 'inv', estimate: 'est' };
function TagChip({ tag, by }: { tag?: Tag; by?: string }) {
  if (!tag) return <span className="bm-tag">Not published</span>;
  return <span className={`bm-tag ${TAG_CLS[tag]}`}>{TAG_LABEL[tag] + (by ? `, ${by}` : '')}</span>;
}
function Stats({ list, sm }: { list: BusinessStat[]; sm?: boolean }) {
  return (
    <div className="bm-stats">
      {list.map((s) => (
        <div className={`bm-stat${sm ? ' sm' : ''}`} key={s.value + s.note}>
          <b className={s.tag === 'estimate' ? 'bm-estv' : undefined}>{s.value}</b>
          <TagChip tag={s.tag} by={s.by} />
          <span>{s.note}</span>
        </div>
      ))}
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthIdx = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
const monthLabel = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(2, 4)}`;

function Chart({ chart }: { chart: NonNullable<NonNullable<Model['numbers']>['full']>['chart'] & object }) {
  const W = 338, H = 156, L = 42, R = 10, T = 18, B = 26;
  const pts = chart.points;
  const lo = Math.min(...pts.map((p) => p.value)), hi = Math.max(...pts.map((p) => p.value));
  const log = hi / lo >= 20;
  const m0 = monthIdx(pts[0]!.date), m1 = monthIdx(pts[pts.length - 1]!.date);
  const X = (d: string) => L + ((monthIdx(d) - m0) / Math.max(1, m1 - m0)) * (W - L - R);
  const top = log ? Math.ceil(Math.log10(hi) * 10) / 10 + 0.15 : hi * 1.15;
  const bot = log ? Math.floor(Math.log10(lo)) : 0;
  const Y = (v: number) => T + (1 - ((log ? Math.log10(v) : v) - bot) / (top - bot)) * (H - T - B);
  const grid = log ? Array.from({ length: Math.floor(top) - bot + 1 }, (_, i) => 10 ** (bot + i)) : [0, hi / 2, hi];
  const fmtV = (v: number) => `$${v >= 1 ? Math.round(v) : v}M`;
  const line = pts.filter((p) => !p.floor);
  const ticks = [pts[0]!, pts[Math.floor(pts.length / 2)]!, pts[pts.length - 1]!].filter((p, i, a) => a.findIndex((q) => q.date === p.date) === i);
  const placed: { x: number; y: number }[] = [];
  return (
    <svg className="bm-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={chart.label}>
      <title>{chart.title}</title>
      {grid.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="grid" />
          <text x={L - 6} y={Y(v) + 3.5} textAnchor="end">
            {fmtV(v)}
          </text>
        </g>
      ))}
      {ticks.map((p, i) => (
        <text key={p.date} x={X(p.date)} y={H - 8} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>
          {monthLabel(p.date)}
        </text>
      ))}
      <path d={line.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(p.value).toFixed(1)}`).join(' ')} className={`ln${line.every((p) => p.tag === 'estimate') ? ' est' : ''}`} />
      {pts.map((p, i) => {
        const x = X(p.date), y = Y(p.value);
        const near = placed.some((q) => Math.abs(q.x - x) < 44 && Math.abs(q.y - y) < 16);
        const ly = near ? y + 17 : y - 9;
        placed.push({ x, y: ly });
        const anchor = i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle';
        const lx = i === 0 ? x + 6 : i === pts.length - 1 ? W - R : x;
        return (
          <g key={p.date + i}>
            {p.floor ? <path d={`M${x} ${y - 5} L${x + 5} ${y + 4} L${x - 5} ${y + 4}Z`} className="tri" /> : <circle cx={x} cy={y} r="4" className={p.tag === 'estimate' ? 'dot est' : 'dot'} />}
            <text className="v" x={lx} y={ly} textAnchor={anchor}>
              {p.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Numbers({ n }: { n: NonNullable<Model['numbers']> }) {
  const full = n.full;
  const chart = full?.chart;
  const legend = chart ? [...new Map(chart.points.map((p) => [`${p.tag}|${p.by ?? ''}|${!!p.floor}`, p])).values()] : [];
  const parts = (chart ? 1 : 0) + (full?.groups.length ?? 0);
  return (
    <section className="bm-blk" data-sec="Key numbers" aria-labelledby="bm-num-h">
      <div className="bm-bh">
        <h2 id="bm-num-h">The numbers we have</h2>
        <small>each says who said it</small>
      </div>
      <Stats list={n.stats} />
      <details className="bm-fold">
        <summary>
          <span className="bm-fold-t">
            What the tags mean<small>From most to least certain</small>
          </span>
          <Chev />
        </summary>
        <div className="bm-fold-body">
          <ul className="bm-tiers">
            <li>
              <TagChip tag="filing" />
              <span>Audited, in a regulatory filing.</span>
            </li>
            <li>
              <TagChip tag="company" />
              <span>Said by the company itself, unaudited.</span>
            </li>
            <li>
              <TagChip tag="investor" />
              <span>Said by a backer, who has a reason to round up.</span>
            </li>
            <li>
              <TagChip tag="estimate" />
              <span>
                An analyst’s model, shown with a <span className="bm-estv">dotted underline</span> and hollow dots on charts.
              </span>
            </li>
            <li>
              <TagChip />
              <span>Nobody has published it. We never guess.</span>
            </li>
          </ul>
        </div>
      </details>
      {full && parts > 0 && (
        <details className="bm-fold">
          <summary>
            <span className="bm-fold-t">
              The numbers in full<small>{full.sub}</small>
            </span>
            <span className="bm-fold-c">
              {parts} {parts === 1 ? 'part' : 'parts'}
            </span>
            <Chev />
          </summary>
          <div className="bm-fold-body">
            {chart && (
              <>
                <div className="bm-bh">
                  <h3>{chart.title}</h3>
                  <small>{chart.sub}</small>
                </div>
                <Chart chart={chart} />
                <div className="bm-legend">
                  {legend.map((p) => (
                    <span key={`${p.tag}${p.by}${p.floor}`}>
                      <span>{p.floor ? 'Triangle' : p.tag === 'estimate' ? 'Hollow dots' : 'Dots'}</span> <TagChip tag={p.tag} by={p.by} />
                    </span>
                  ))}
                </div>
              </>
            )}
            {full.groups.map((g) => (
              <div key={g.title} className="bm-group">
                <div className="bm-bh">
                  <h3>{g.title}</h3>
                  <small>{g.sub}</small>
                </div>
                <Stats list={g.stats} sm />
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

// ---------- money map ----------
/** Lays the diagram out from data: columns left to right, nodes stacked in each, edges as curves. */
export function layoutDiagram(d: BusinessDiagram, W = 338) {
  const NODE_H = 44, PITCH = 64;
  const C = Math.max(...d.nodes.map((n) => n.col)) + 1;
  const G = C === 1 ? 0 : C === 2 ? 80 : 14;
  const colW = (W - G * (C - 1)) / C;
  const cols = Array.from({ length: C }, (_, c) => d.nodes.filter((n) => n.col === c));
  const H = Math.max(...cols.map((c) => c.length * PITCH - (PITCH - NODE_H))) + 8;
  const at = new Map<string, { x: number; y: number; w: number; h: number }>();
  cols.forEach((list, c) => {
    const h = list.length * PITCH - (PITCH - NODE_H);
    const y0 = (H - h) / 2;
    list.forEach((n, i) => at.set(n.id, { x: c * (colW + G), y: y0 + i * PITCH, w: colW, h: NODE_H }));
  });
  const out = new Map<string, number>(); // edges already leaving a node, to fan them out
  const leaving = (id: string) => d.edges.filter((e) => e.from === id && d.nodes.find((n) => n.id === e.to)!.col !== d.nodes.find((n) => n.id === id)!.col).length;
  const edges = d.edges.map((e) => {
    const a = at.get(e.from)!, b = at.get(e.to)!;
    if (Math.abs(a.x - b.x) < 1) {
      // same column: a short vertical arrow near the right edge, its label to the left
      const x = a.x + a.w - 20;
      const [y1, y2] = a.y < b.y ? [a.y + a.h, b.y - 2] : [a.y, b.y + b.h + 2];
      return { ...e, d: `M${x} ${y1} L${x} ${y2}`, lx: x - 6, ly: (y1 + y2) / 2 + 4, anchor: 'end' as const };
    }
    const k = out.get(e.from) ?? 0;
    out.set(e.from, k + 1);
    const n = leaving(e.from);
    const ys = a.y + a.h / 2 + (n > 1 ? (k - (n - 1) / 2) * 8 : 0);
    const forward = b.x > a.x;
    const x1 = forward ? a.x + a.w : a.x, x2 = forward ? b.x - 2 : b.x + b.w + 2;
    const y2 = b.y + b.h / 2;
    const mx = (x1 + x2) / 2;
    return { ...e, d: Math.abs(ys - y2) < 1 ? `M${x1} ${ys} L${x2} ${y2}` : `M${x1} ${ys} C${mx} ${ys} ${mx} ${y2} ${x2} ${y2}`, lx: mx, ly: Math.min(ys, y2) - 4, anchor: 'middle' as const };
  });
  return { W, H, at, edges };
}

function Diagram({ d }: { d: BusinessDiagram }) {
  const id = useId().replace(/:/g, '');
  const { W, H, at, edges } = layoutDiagram(d);
  return (
    <figure className="bm-mapfig">
      <svg className="bm-map-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={d.label}>
        <title>{d.title}</title>
        <defs>
          <marker id={`ah-${id}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path className="ah" d="M0 0L8 4L0 8z" />
          </marker>
        </defs>
        {d.nodes.map((n) => {
          const p = at.get(n.id)!;
          return (
            <g key={n.id}>
              <rect className={`box${n.style === 'src' ? ' src' : n.style === 'ending' ? ' dash' : ''}`} x={p.x} y={p.y} width={p.w} height={p.h} rx="8" />
              <text x={p.x + 10} y={p.y + (n.sub ? 18 : 26)}>
                {n.label}
              </text>
              {n.sub && (
                <text className="s" x={p.x + 10} y={p.y + 33}>
                  {n.sub}
                </text>
              )}
            </g>
          );
        })}
        {edges.map((e, i) => (
          <g key={i}>
            <path className={`edge${e.faint ? ' faint' : ''}`} markerEnd={`url(#ah-${id})`} d={e.d} />
            {e.label && (
              <text className="s" x={e.lx} y={e.ly} textAnchor={e.anchor}>
                {e.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <figcaption>{d.caption}</figcaption>
    </figure>
  );
}

function MapGroup({ g }: { g: BusinessMapGroup }) {
  return (
    <details className={`bm-mg${g.shut ? ' shutg' : ''}`}>
      <summary>
        <span className="bm-stack">
          {g.items.slice(0, 3).map((i) => (
            <Tile key={i.name} logo={i.logo} mono={i.mono} name={i.name} size={20} />
          ))}
        </span>
        <span className="bm-mg-name">
          {g.name}
          <small>{g.items.length}</small>
        </span>
        <Chev />
        <span className="bm-mg-to">
          {g.shut ? (
            <span>Kept for context</span>
          ) : g.feeds.length ? (
            <>
              <Glyph k="feeds" />
              <span>
                feeds{' '}
                {g.feeds.map((t, i) => (
                  <span key={t}>
                    <b>{t}</b>
                    {i < g.feeds.length - 1 ? ', ' : ''}
                  </span>
                ))}
              </span>
            </>
          ) : (
            <span>{g.how}</span>
          )}
        </span>
      </summary>
      {(g.shut || g.feeds.length > 0) && <p className="bm-mg-how">{g.how}</p>}
      <ul className="bm-items">
        {g.items.map((i) => (
          <li className={`bm-it${g.shut ? ' x' : ''}`} key={i.name}>
            <Tile logo={i.logo} mono={i.mono} name={i.name} size={20} />
            <b>{i.name}</b>
            <p>{i.what}</p>
            <span className="bm-earn">{i.earn}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// ---------- the section ----------
export function BusinessModel({ model: m, links }: { model: Model; links: StoryLinkProps }) {
  const priv = m.kind === 'private';
  const priced = byPrice(m);
  const { top, rest } = splitRows(m);
  const groups = [...m.map.groups.filter((g) => !g.shut), ...m.map.groups.filter((g) => g.shut)];
  const q = m.quarter.items;
  const lead = QUARTER_LABEL[q[0]!.kind]!;
  const { mission = '', missionUrl = '' } = companyBySlug(m.slug) ?? {};
  const checked = new Date(m.checked + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <div className="bm">
      <div className="bm-head" data-sec="Explainer">
        <Tile logo={m.logo} mono={m.mono} name={m.name} size={44} company={m.logo ? undefined : m.slug} />
        <div>
          <h1>{m.name}</h1>
          {/* the tagline is the company's own mission statement (owner, 2026-12-15), with its source */}
          {mission ? (
            <p className="bm-mission">
              {mission}
              {missionUrl && (
                <a href={missionUrl} target="_blank" rel="noreferrer" aria-label="Mission source">
                  <ArrowSquareOut size={12} />
                </a>
              )}
            </p>
          ) : null}
          <p className="bm-sub">{m.sub}</p>
        </div>
        {priv && <span className="bm-pill">Private, no audited numbers</span>}
      </div>
      <div className="bm-blk" data-sec="Explainer">
        <p className="bm-explain">{m.explainer}</p>
        <div className="bm-how">
          <small>How it makes money</small>
          <p>{m.how}</p>
        </div>
      </div>

      {m.numbers && <Numbers n={m.numbers} />}

      <section className="bm-blk" data-sec="Where the money comes from" aria-labelledby="bm-mix-h">
        <div className="bm-bh">
          <h2 id="bm-mix-h">{m.mix.title}</h2>
          <small>{m.mix.sub}</small>
        </div>
        <div className="bm-rows">
          {top.map((r) => (
            <Row key={r.id} r={r} priv={priced} links={links} />
          ))}
        </div>
        {rest.length > 0 && (
          <details className="bm-fold">
            <summary>
              <span className="bm-stack">
                {rest.map((r) => (
                  <Tile key={r.id} logo={r.logo} mono={r.mono} name={r.name} size={20} />
                ))}
              </span>
              <span className="bm-fold-t">
                {rest.length} {priced ? (rest.length === 1 ? 'more product' : 'more products') : rest.length === 1 ? 'smaller line' : 'smaller lines'}
                <small>{rest.map((r) => r.name).join(', ')}</small>
              </span>
              {!priced && <span className="bm-fold-c">~{togetherShare(rest)}% together</span>}
              <Chev />
            </summary>
            <div className="bm-fold-body bm-rows">
              {rest.map((r) => (
                <Row key={r.id} r={r} priv={priced} links={links} />
              ))}
            </div>
          </details>
        )}
        {m.pricing && (
          <details className="bm-fold">
            <summary>
              <span className="bm-fold-t">
                {m.pricing.title}
                <small>{m.pricing.sub}</small>
              </span>
              <Chev />
            </summary>
            <div className="bm-fold-body">
              <table className="bm-ptab">
                <thead>
                  <tr>
                    {m.pricing.columns.map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {m.pricing.rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((c, j) => (
                        <td key={j}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {m.pricing.note && <p className="bm-note">{m.pricing.note}</p>}
            </div>
          </details>
        )}
        {m.mix.note && <p className="bm-note">{m.mix.note}</p>}
      </section>

      <section className="bm-blk" data-sec="Latest quarter" aria-label={m.quarter.title}>
        <details className="bm-qc">
          <summary>
            <span className="bm-qc-t">
              {m.quarter.title}
              <span className="bm-note">{m.quarter.sub}</span>
            </span>
            <span className="bm-qc-c">
              {q.length} {q.length === 1 ? 'change' : 'changes'}
            </span>
            <Chev />
            <span className="bm-qc-lead">
              <span className={`bm-qk ${lead.cls}`}>
                <Glyph k={q[0]!.kind} />
              </span>
              <span>{q[0]!.text}</span>
            </span>
          </summary>
          <ul>
            {q.map((it) => {
              const k = QUARTER_LABEL[it.kind]!;
              return (
                <li key={it.text}>
                  <span className={`bm-qk ${k.cls}`}>
                    <Glyph k={it.kind} />
                  </span>
                  <span>
                    <b>{k.label}.</b> {it.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      </section>

      {(groups.length > 0 || m.map.diagram) && (
        <section className="bm-blk" data-sec="Money map" aria-labelledby="bm-map-h">
          <div className="bm-bh">
            <h2 id="bm-map-h">Money map</h2>
            <small>{m.map.sub}</small>
          </div>
          {m.map.diagram && <Diagram d={m.map.diagram} />}
          <div>
            {groups.map((g) => (
              <MapGroup key={g.name} g={g} />
            ))}
          </div>
        </section>
      )}

      {m.bets.items.length > 0 && (
        <section className="bm-blk" data-sec="Early bets" aria-labelledby="bm-bets-h">
          <div className="bm-bh">
            <h2 id="bm-bets-h">Early bets</h2>
            <small>{m.bets.sub}</small>
          </div>
          <div className="bm-rows">
            {m.bets.items.map((b) => (
              <Bet key={b.id} b={b} links={links} />
            ))}
          </div>
        </section>
      )}

      <section className="bm-blk" data-sec="Sources" aria-label="About these numbers">
        <details className="bm-fold">
          <summary>
            <span className="bm-fold-t">
              About these numbers
              <small>
                {m.sources.length} {m.sources.length === 1 ? 'source' : 'sources'}, refresh dates
              </small>
            </span>
            <Chev />
          </summary>
          <div className="bm-fold-body">
            <p className="bm-note">
              {m.asOf} Checked {checked}.
            </p>
            <ol className="bm-srcl">
              {m.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </details>
      </section>
    </div>
  );
}
