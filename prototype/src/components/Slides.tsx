import { useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  CheckCircle,
  XCircle,
  Scales,
  Newspaper,
  Lightbulb,
  ArrowsLeftRight,
  Target,
  ShieldWarning,
  MagnifyingGlassPlus,
  ArrowRight,
} from '@phosphor-icons/react';
import type {
  CallItSlide,
  EvidenceSlide,
  FlowSlide,
  MetricSlide,
  MindMapSlide,
  OpinionSlide,
  PathsSlide,
  ScreenshotSlide,
  Slide,
  Story,
  TextSlide,
  TimelineSlide,
} from '../types';
import { Diagram, type DEdge, type DNode } from './Diagram';
import { useStore } from '../store';
import { SKILL_LABEL } from '../data/skills';
import { CueBlock, CueIconBadge, FitFigure, charsStyle } from './Cue';
import { sourceHref } from '../source-url';
import { Logo } from './Logo';
import { callitOrder } from '../../../shared/callit';

export function Cite({ cite }: { cite?: { label: string; url: string } }) {
  if (!cite) return null;
  const href = sourceHref(cite.url);
  if (!href) return <span className="cite">{cite.label}</span>; // source deleted: a label, not a link
  return (
    <a className="cite" href={href} target="_blank" rel="noreferrer">
      {cite.label}
      <ArrowSquareOut size={12} aria-hidden="true" />
    </a>
  );
}

function Head({ slide, first }: { slide: Slide; first?: boolean }) {
  return (
    <>
      {first ? <h1 className="s-h s-h-first">{slide.h}</h1> : <h2 className="s-h">{slide.h}</h2>}
      {slide.p && <p className="s-p">{slide.p}</p>}
    </>
  );
}

export interface Where {
  branch: number; // index of the mind-map branch this slide sits under
  labels: string[];
  mapId: string;
}

export interface SlideProps {
  story: Story;
  slide: Slide;
  index: number;
  jump: (id: string) => void;
  where?: Where | null;
  related?: Story[]; // up to 2 related stories that are loaded
  openStory?: (id: string) => void;
  goTo?: (slideIndex: number) => void;
}

// Background echo of the story's mind map: the same spokes, your branch lit. Keeps every text slide
// tied to the map so you always know which part of the argument you're in.
function MapEcho({ where, jump }: { where: Where; jump: (id: string) => void }) {
  const n = where.labels.length;
  return (
    <>
      <svg className="echo" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        {where.labels.map((_, i) => {
          const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
          const x = 50 + Math.cos(ang) * 38;
          const y = 50 + Math.sin(ang) * 38;
          const on = i === where.branch;
          return (
            <g key={i} className={on ? 'echo-on' : ''}>
              <path d={`M50,50 Q${50 + Math.cos(ang + 0.5) * 20},${50 + Math.sin(ang + 0.5) * 20} ${x},${y}`} />
              <circle cx={x} cy={y} r={on ? 3.2 : 2} />
            </g>
          );
        })}
        <circle cx="50" cy="50" r="5" className="echo-core" />
      </svg>
      <button className="where" onClick={() => jump(where.mapId)} aria-label={`On the map: ${where.labels[where.branch]}. Open the map`}>
        <span className="where-dot" aria-hidden="true" />
        {where.labels[where.branch]}
      </button>
    </>
  );
}

export function SlideBody(props: SlideProps) {
  const { slide } = props;
  switch (slide.kind) {
    case 'text':
      return <TextView {...props} slide={slide} />;
    case 'mindmap':
      return <MindMapView {...props} slide={slide} />;
    case 'timeline':
      return <TimelineView {...props} slide={slide} />;
    case 'paths':
      return <PathsView {...props} slide={slide} />;
    case 'flow':
      return <FlowView {...props} slide={slide} />;
    case 'screenshot':
      return <ScreenshotView {...props} slide={slide} />;
    case 'evidence':
      return <EvidenceView {...props} slide={slide} />;
    case 'callit':
      return <CallItView {...props} slide={slide} />;
    case 'metric':
      return <MetricView {...props} slide={slide} />;
    case 'opinion':
      return <OpinionView {...props} slide={slide} />;
    default: {
      // Unknown kind (e.g. a story written by a newer generator): degrade to heading + paragraph.
      const s = slide as { h?: unknown; p?: unknown };
      return (
        <div className="s-text">
          {typeof s.h === 'string' && <h2 className="s-h">{s.h}</h2>}
          {typeof s.p === 'string' && s.p && <p className="s-p">{s.p}</p>}
        </div>
      );
    }
  }
}

function TextView({ story, slide, index, where, jump }: SlideProps & { slide: TextSlide }) {
  return (
    <div className={`s-text${index === 0 ? ' s-cover' : ''}${where ? ' has-echo' : ''}`}>
      {where && <MapEcho where={where} jump={jump} />}
      {index > 0 && !slide.big && !slide.compare && <CueIconBadge icon={slide.icon} />}
      {slide.big && (
        <div className="s-big" style={charsStyle(slide.big)} aria-label={`${slide.big} ${slide.bigLabel || ''}`}>
          <FitFigure text={slide.big} />
          {slide.bigLabel && <small>{slide.bigLabel}</small>}
        </div>
      )}
      <Head slide={slide} first={index === 0} />
      <CueBlock slide={slide} />
      <Cite cite={slide.cite} />
      {index === 0 && (
        <p className="cover-meta">
          {story.slides.length} slides, about {Math.max(2, Math.round(story.slides.length * 0.3))} min. Trains {story.competencies.map((c) => SKILL_LABEL[c].toLowerCase()).join(', ')}.
        </p>
      )}
    </div>
  );
}

const BRANCH_ICON = {
  decision: Target,
  mechanism: ArrowsLeftRight,
  tradeoff: Scales,
  evidence: Newspaper,
  customer: Lightbulb,
  mission: Target,
};

function MindMapView({ slide, jump }: SlideProps & { slide: MindMapSlide }) {
  // The map explains the article's core idea: centre = the claim, branches = the parts of the argument.
  // First tap reads the branch's gist; "Go deeper" jumps to the slides that unpack it.
  const [sel, setSel] = useState<number | null>(null);
  const nodes = useMemo<DNode[]>(() => {
    const n = slide.branches.length;
    const out: DNode[] = [{ id: 'core', x: 50, y: 47, className: 'mm-core', content: <span>{slide.center}</span> }];
    slide.branches.forEach((b, i) => {
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2 + (i % 2 ? 0.18 : -0.1);
      const r = i % 2 ? 0.86 : 1;
      const Icon = BRANCH_ICON[b.type];
      out.push({
        id: `b${i}`,
        x: 50 + Math.cos(ang) * 31 * r,
        y: 47 + Math.sin(ang) * 41 * r,
        className: `mm-branch mm-${b.type}${sel === i ? ' on' : ''}`,
        label: `${b.label}: ${b.gist}`,
        onClick: () => setSel(i),
        content: (
          <>
            <Icon size={14} weight="bold" aria-hidden="true" />
            <span>{b.label}</span>
          </>
        ),
      });
    });
    return out;
  }, [slide, sel]);
  const edges = useMemo(() => {
    const e: DEdge[] = slide.branches.map((b, i) => ({
      from: 'core',
      to: `b${i}`,
      tone: sel === i ? 'accent' : b.type === 'decision' ? 'accent' : 'muted',
      flow: sel === i,
    }));
    slide.branches.forEach((b, i) => (b.links || []).forEach((j) => e.push({ from: `b${i}`, to: `b${j}`, tone: 'muted', dashed: true })));
    return e;
  }, [slide, sel]);
  const b = sel !== null ? slide.branches[sel] : null;
  return (
    <div className="s-mindmap">
      <Head slide={slide} />
      <Diagram nodes={nodes} edges={edges} height="auto" curve={0.28} ariaLabel={`Mind map: ${slide.center}`} />
      <div className={`mm-gist${b ? ' on' : ''}`} aria-live="polite">
        {b ? (
          <>
            <p>
              <strong>{b.label}.</strong> {b.gist}
            </p>
            <button className="pill pill-solid" onClick={() => jump(b.target)}>
              Go deeper <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </button>
          </>
        ) : (
          <p className="s-hint">Tap a branch to see that part of the idea.</p>
        )}
      </div>
    </div>
  );
}

const fmtTl = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : /^\d{4}-\d{2}$/.test(d)
      ? new Date(d + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      : d;

function TimelineView({ slide }: SlideProps & { slide: TimelineSlide }) {
  const [sel, setSel] = useState(slide.events.length - 1);
  const ev = slide.events[sel];
  return (
    <div className="s-timeline">
      <Head slide={slide} />
      <ol className="tl" aria-label="Timeline milestones">
        {slide.events.map((e, i) => (
          <li key={i} className={i === sel ? 'on' : i < sel ? 'past' : ''}>
            <button onClick={() => setSel(i)} aria-pressed={i === sel} aria-label={`${e.date}: ${e.label}`}>
              <span className="tl-dot" aria-hidden="true" />
              <span className="tl-date">{fmtTl(e.date)}</span>
              <span className="tl-label">{e.label}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="tl-detail" aria-live="polite">
        <p>{ev.detail}</p>
        {ev.changed && (
          <p className="tl-changed">
            <strong>What changed:</strong> {ev.changed}
          </p>
        )}
        <Cite cite={ev.source} />
      </div>
    </div>
  );
}

function PathsView({ story, slide }: SlideProps & { slide: PathsSlide }) {
  const { s, call } = useStore();
  const k = `${story.id}#${slide.id}`;
  const picked = s.calls[k];
  const rows: { key: keyof typeof slide.a; label: string; Icon: typeof Target }[] = [
    { key: 'benefits', label: 'Who wins', Icon: CheckCircle },
    { key: 'costs', label: 'What it costs', Icon: ShieldWarning },
    { key: 'favoredWhen', label: 'Pick it when', Icon: Scales },
  ];
  return (
    <div className="s-paths">
      <Head slide={slide} />
      <p className="paths-q">{slide.question}</p>
      <div className="paths" role="table" aria-label="Two decision paths compared">
        <div className="paths-row paths-titles" role="row">
          {(['a', 'b'] as const).map((side) => (
            <div key={side} role="columnheader" className={`path-title path-${side}`}>
              <span className="path-letter">{side.toUpperCase()}</span>
              <strong>{slide[side].title}</strong>
              <span className="path-thesis">{slide[side].thesis}</span>
            </div>
          ))}
        </div>
        {rows.map(({ key, label, Icon }) => (
          <div key={key} className="paths-row" role="row">
            <div className="paths-label" role="rowheader">
              <Icon size={13} weight="bold" aria-hidden="true" /> {label}
            </div>
            {(['a', 'b'] as const).map((side) => (
              <div key={side} role="cell" className="paths-cell">
                <ul>
                  {(slide[side][key] as string[]).map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="paths-pick">
        {picked ? (
          <p>
            You backed <strong>{picked.pick === 0 ? 'A' : 'B'}</strong>.
            {slide.chose &&
              (slide.chose === (picked.pick === 0 ? 'a' : 'b') ? (
                <> Same call as the company. The next slides show whether it paid off.</>
              ) : (
                <> The company went with <strong>{slide.chose.toUpperCase()}</strong>. Keep your reasoning in mind and see if the next slides change it.</>
              ))}
          </p>
        ) : (
          <>
            <span>Which would you ship?</span>
            <button className="pill" onClick={() => call(story.id, slide.id, 0, slide.chose ? slide.chose === 'a' : true)}>
              Path A
            </button>
            <button className="pill" onClick={() => call(story.id, slide.id, 1, slide.chose ? slide.chose === 'b' : true)}>
              Path B
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function FlowView({ slide }: SlideProps & { slide: FlowSlide }) {
  const nodes = useMemo<DNode[]>(
    () => slide.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, className: `flow-node tone-${n.tone || 'plain'}`, content: n.label })),
    [slide],
  );
  const edges = useMemo(() => slide.edges.map((e) => ({ ...e, flow: e.tone === 'accent' || e.tone === 'warn' })), [slide]);
  return (
    <div className="s-flow">
      <Head slide={slide} />
      <Diagram nodes={nodes} edges={edges} height="auto" curve={0.22} grid ariaLabel={slide.h} />
      {slide.caption && <p className="s-caption">{slide.caption}</p>}
      <Cite cite={slide.cite} />
    </div>
  );
}

function ScreenshotView({ slide }: SlideProps & { slide: ScreenshotSlide }) {
  const [sel, setSel] = useState<number | null>(0);
  // licensed press images must stay unaltered: markers sit in a gutter beside the image, not on it
  const beside = (slide as ScreenshotSlide & { beside?: boolean }).beside;
  return (
    <div className="s-shot">
      <Head slide={slide} />
      <figure className={`shot${beside ? ' shot-beside' : ''}`}>
        <div className="shot-frame">
          <img src={slide.img} alt={slide.alt} loading="lazy" />
          {beside && <div className="shot-gutter" aria-hidden="true" />}
          {slide.annotations.map((a, i) => (
            <button
              key={i}
              className={`hotspot${sel === i ? ' on' : ''}`}
              style={beside ? { left: 'calc(100% + 18px)', top: `${a.y}%` } : { left: `${a.x}%`, top: `${a.y}%` }}
              onClick={() => setSel(i)}
              aria-label={`Detail ${i + 1}: ${a.label}`}
              aria-pressed={sel === i}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <figcaption>
          {slide.reconstruction && <span className="recon">Illustrative reconstruction</span>}
          Image: <a href={slide.creditUrl} target="_blank" rel="noreferrer">{slide.credit}</a>
        </figcaption>
      </figure>
      {sel !== null && (
        <div className="shot-detail" aria-live="polite">
          <MagnifyingGlassPlus size={14} weight="bold" aria-hidden="true" />
          <strong>{slide.annotations[sel].label}</strong>
          <span>{slide.annotations[sel].detail}</span>
        </div>
      )}
    </div>
  );
}

function EvidenceView({ slide }: SlideProps & { slide: EvidenceSlide }) {
  return (
    <div className="s-evidence">
      <Head slide={slide} />
      <ul className="ev">
        {slide.items.map((it, i) => (
          <li key={i} className={`ev-${it.basis}`}>
            <span>{it.text}</span>
            <Cite cite={it.source} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CallItView({ story, slide }: SlideProps & { slide: CallItSlide }) {
  const { s, call } = useStore();
  const k = `${story.id}#${slide.id}`;
  const done = s.calls[k];
  return (
    <div className="s-callit">
      <Head slide={slide} />
      <p className="callit-q">{slide.prompt}</p>
      <div className="callit-opts">
        {/* shown in callitOrder (shared/callit.ts); `i` stays the stored index, so earlier answers still match */}
        {callitOrder(story.id, slide).map((i) => {
          const o = slide.options[i]!;
          const state = done ? (o.correct ? 'right' : done.pick === i ? 'wrong' : 'dim') : '';
          return (
            <button key={i} className={`opt ${state}`} disabled={!!done} onClick={() => call(story.id, slide.id, i, o.correct)} aria-pressed={done?.pick === i}>
              {done && o.correct && <CheckCircle size={16} weight="fill" aria-hidden="true" />}
              {done && !o.correct && done.pick === i && <XCircle size={16} weight="fill" aria-hidden="true" />}
              <span>{o.text}</span>
            </button>
          );
        })}
      </div>
      {done && (
        <div aria-live="polite">
          {!done.correct && slide.options[done.pick]?.why && <p className="callit-why callit-why-wrong">{slide.options[done.pick].why}</p>}
          <p className="callit-why">{slide.options.find((o) => o.correct)?.why}</p>
        </div>
      )}
    </div>
  );
}

function MetricView({ slide }: SlideProps & { slide: MetricSlide }) {
  return (
    <div className="s-metric">
      <Head slide={slide} />
      <div className="metric-card">
        <div className="metric-name">{slide.metric}</div>
        <dl>
          <dt>Why teams watch it</dt>
          <dd>{slide.why}</dd>
          <dt>Challenge it</dt>
          <dd>{slide.challenge}</dd>
          <dt>Pair it with</dt>
          <dd>{slide.counter}</dd>
        </dl>
      </div>
    </div>
  );
}

function OpinionView({ story, slide, related, openStory }: SlideProps & { slide: OpinionSlide }) {
  const { s, commit } = useStore();
  const st = s.stances[story.id];
  return (
    <div className="s-opinion">
      <Head slide={slide} />
      <blockquote className="stance">{slide.stance}</blockquote>
      <p className="mind">
        <strong>What would change my mind:</strong> {slide.mindChange}
      </p>
      <div className="stance-pick" role="group" aria-label="Your position">
        <button className={`pill${st === 'agree' ? ' on' : ''}`} onClick={() => commit(story.id, 'agree')} aria-pressed={st === 'agree'}>
          I'd back this
        </button>
        <button className={`pill${st === 'disagree' ? ' on' : ''}`} onClick={() => commit(story.id, 'disagree')} aria-pressed={st === 'disagree'}>
          I'd argue against
        </button>
      </div>
      {/* The debate rehearsal and the "Debate-ready?" self-check gave way to the final-round quiz
          before this slide (owner, 2026-12-12; specs/story-writing-brief.md). */}
      {related && related.length > 0 && openStory && (
        <nav className="loops" aria-label="Keep pulling the thread">
          <span>Keep pulling the thread</span>
          {related.slice(0, 2).map((r) => (
            <button key={r.id} className="loop thread-card" onClick={() => openStory(r.id)}>
              {r.subjects[0] ? <Logo slug={r.subjects[0]} size={18} /> : <ArrowsLeftRight size={14} weight="bold" aria-hidden="true" />}
              <span>{r.slides[0]!.h}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
