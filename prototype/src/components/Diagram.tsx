import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// A small line-diagram engine: HTML nodes placed by percentage, SVG connectors
// measured from the real node boxes so lines meet edges cleanly at any phone size.

export interface DNode {
  id: string;
  x: number;
  y: number;
  content: ReactNode;
  className?: string;
  onClick?: () => void;
  label?: string; // accessible name when clickable
  pin?: boolean; // keep fixed during collision relaxation
}
export interface DEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  tone?: 'accent' | 'muted' | 'warn';
  flow?: boolean; // animated travelling dashes
}

type Box = { cx: number; cy: number; hw: number; hh: number };

function borderPoint(b: Box, tx: number, ty: number) {
  const dx = tx - b.cx;
  const dy = ty - b.cy;
  if (dx === 0 && dy === 0) return { x: b.cx, y: b.cy };
  const t = Math.min(dx ? (b.hw + 4) / Math.abs(dx) : Infinity, dy ? (b.hh + 4) / Math.abs(dy) : Infinity);
  return { x: b.cx + dx * t, y: b.cy + dy * t };
}

export function Diagram({
  nodes,
  edges,
  height = 340,
  curve = 0.35,
  grid = false,
  ariaLabel,
}: {
  nodes: DNode[];
  edges: DEdge[];
  height?: number | string;
  curve?: number;
  grid?: boolean;
  ariaLabel: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [pos, setPos] = useState<Record<string, { x: number; y: number }>>({});

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    type Item = { id: string; w: number; h: number; x: number; y: number; pin: boolean };
    // Push overlapping nodes apart (along the axis of least overlap) until none touch, keeping them inside the box.
    // Returns true when the layout is clean. Every node takes part; pinned ones just move less.
    // yOnly: separate along the vertical axis only (for rows too wide to sit side by side).
    const relax = (items: Item[], W: number, H: number, gap: number, yOnly = false) => {
      for (let it = 0; it < 300; it++) {
        let moved = false;
        for (let i = 0; i < items.length; i++)
          for (let j = i + 1; j < items.length; j++) {
            const a = items[i];
            const b = items[j];
            const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x);
            const oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y);
            if (ox <= 0 || oy <= 0) continue;
            moved = true;
            const wa = a.pin ? 0.25 : b.pin ? 0.75 : 0.5;
            const wb = 1 - wa;
            if (ox < oy && !yOnly) {
              const d = (a.x < b.x ? -1 : 1) * ox;
              a.x += d * wa;
              b.x -= d * wb;
            } else {
              const d = (a.y < b.y ? -1 : 1) * oy;
              a.y += d * wa;
              b.y -= d * wb;
            }
          }
        for (const n of items) {
          n.x = Math.max(n.w / 2 + 2, Math.min(W - n.w / 2 - 2, n.x));
          n.y = Math.max(n.h / 2 + 2, Math.min(H - n.h / 2 - 2, n.y));
        }
        if (!moved) return true;
      }
      return false;
    };
    const touching = (items: Item[]) =>
      items.some((a, i) => items.slice(i + 1).some((b) => (a.w + b.w) / 2 > Math.abs(a.x - b.x) + 1 && (a.h + b.h) / 2 > Math.abs(a.y - b.y) + 1));
    const read = (W: number, H: number) =>
      nodes
        .map((n) => {
          const ne = refs.current[n.id];
          if (!ne) return null;
          return { id: n.id, w: ne.offsetWidth, h: ne.offsetHeight, x: (n.x / 100) * W, y: (n.y / 100) * H, pin: !!n.pin };
        })
        .filter(Boolean) as Item[];
    const measure = () => {
      const r = el.getBoundingClientRect();
      const W = r.width;
      const H = r.height;
      // Node sizes depend on the font (Linux CI, phones and web fonts all differ), so lay out at the measured size.
      // If the nodes do not fit with the normal gap, try tighter gaps, then the compact node style, and re-measure.
      let items: Item[] = [];
      let clean = false;
      // Then, for rows too wide for the phone: narrower wrapping boxes, and last, stacking crowded nodes vertically.
      const tiers = [
        { tight: false, narrow: false, yOnly: false },
        { tight: true, narrow: false, yOnly: false },
        { tight: false, narrow: true, yOnly: false },
        { tight: false, narrow: true, yOnly: true },
      ];
      for (const t of tiers) {
        el.classList.toggle('diagram-tight', t.tight);
        el.classList.toggle('diagram-narrow', t.narrow);
        for (const gap of [8, 4, 1]) {
          items = read(W, H);
          if (relax(items, W, H, gap, t.yOnly) && !touching(items)) { clean = true; break; }
        }
        if (clean) break;
      }
      // Still crowded (many long labels on a small phone): give the diagram more height, up to twice its box.
      // Only on phones 760px tall or less, where a slide may scroll; the extra height is kept, never shrunk back.
      if (!clean && window.innerHeight <= 760) {
        for (const grow of [1.3, 1.6, 2]) {
          const H2 = Math.round(H * grow);
          el.style.minHeight = `${H2}px`;
          items = read(W, H2);
          if (relax(items, W, H2, 4, true) && !touching(items)) { clean = true; break; }
        }
      }
      const next: Record<string, Box> = {};
      const np: Record<string, { x: number; y: number }> = {};
      for (const n of items) {
        next[n.id] = { cx: n.x, cy: n.y, hw: n.w / 2, hh: n.h / 2 };
        np[n.id] = { x: n.x, y: n.y };
      }
      setSize({ w: W, h: H });
      setBoxes(next);
      setPos(np);
    };
    measure();
    // re-lay out when the box resizes, when a node's own size changes, and once web fonts have loaded
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    Object.values(refs.current).forEach((n) => n && ro.observe(n));
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [nodes]);

  return (
    <div className={`diagram${grid ? ' diagram-grid' : ''}`} ref={wrap} style={{ height }} role="group" aria-label={ariaLabel}>
      <svg className="diagram-lines" width={size.w} height={size.h} aria-hidden="true">
        <defs>
          {(['accent', 'muted', 'warn'] as const).map((t) => (
            <marker key={t} id={`arrow-${t}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M1 1 L9 5 L1 9" fill="none" className={`arrowhead tone-${t}`} />
            </marker>
          ))}
        </defs>
        {edges.map((e, i) => {
          const a = boxes[e.from];
          const b = boxes[e.to];
          if (!a || !b) return null;
          const p1 = borderPoint(a, b.cx, b.cy);
          const p2 = borderPoint(b, a.cx, a.cy);
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          // bend perpendicular to the edge for a free-flowing, hand-laid look
          const mx = (p1.x + p2.x) / 2 - dy * curve * 0.5;
          const my = (p1.y + p2.y) / 2 + dx * curve * 0.5;
          const d = `M${p1.x},${p1.y} Q${mx},${my} ${p2.x},${p2.y}`;
          const tone = e.tone || 'muted';
          const lx = (p1.x + 2 * mx + p2.x) / 4;
          const ly = (p1.y + 2 * my + p2.y) / 4;
          return (
            <g key={i} className={`edge tone-${tone}`} style={{ ['--i' as string]: i }}>
              <path d={d} pathLength={1} className={`edge-line${e.dashed ? ' dashed' : ''}`} markerEnd={e.dashed ? undefined : `url(#arrow-${tone})`} />
              {e.flow && <path d={d} className="edge-flow" />}
              {e.label && (
                <text x={lx} y={ly - 5} className="edge-label" textAnchor="middle">
                  {e.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {nodes.map((n) => {
        const p = pos[n.id];
        const style = p ? { left: p.x, top: p.y } : { left: `${n.x}%`, top: `${n.y}%`, visibility: 'hidden' as const };
        const set = (el: HTMLElement | null) => (refs.current[n.id] = el);
        return n.onClick ? (
          <button key={n.id} ref={set} className={`dnode ${n.className || ''}`} style={style} onClick={n.onClick} aria-label={n.label}>
            {n.content}
          </button>
        ) : (
          <div key={n.id} ref={set} className={`dnode ${n.className || ''}`} style={style}>
            {n.content}
          </div>
        );
      })}
    </div>
  );
}
