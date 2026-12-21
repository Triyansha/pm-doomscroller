// A story as a reel (owner, 2026-12-20): the narrated 3D short from story.reel, in Watch mode. Only the
// reel on screen (`active`) loads three.js and draws; the ones around it show a still title card.
// Tap = pause/play; the bar along the top has one segment per sentence (tap one to jump); at the end, a
// two-answer poll. "Read the story" switches the app to Read mode on the short version of this story.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowCounterClockwise, BookOpenText, Play, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import type { Story } from '../types';
import type { Reel } from '../../../shared/reel';
import { setMode } from './mode';
import { setDepth } from '../depth';
import { CAST_LABEL, DARK_SKY, WORLD_LABEL, WORLD_SKY } from './labels';
import type { ReelEngine } from './engine/engine';

/** After the first tap to play, a reel that comes on screen starts by itself (browsers need one gesture). */
let unlocked = false;
const POLL_KEY = 'pmds-poll';

function readPoll(id: string): 'a' | 'b' | null {
  try {
    const v = (JSON.parse(localStorage.getItem(POLL_KEY) || '{}') as Record<string, string>)[id];
    return v === 'a' || v === 'b' ? v : null;
  } catch {
    return null;
  }
}
function writePoll(id: string, v: 'a' | 'b') {
  try {
    const all = JSON.parse(localStorage.getItem(POLL_KEY) || '{}') as Record<string, string>;
    all[id] = v;
    localStorage.setItem(POLL_KEY, JSON.stringify(all));
  } catch {
    /* not remembered */
  }
}

export const reelAudioUrl = (story: Story) => `/api/reel/${encodeURIComponent(story.id)}/audio?t=${encodeURIComponent(story.reel?.audio?.tag ?? '')}`;

/** Each word's start time inside its sentence, spread by word length (the voice has line timings only). */
export function wordTimes(text: string, start: number, end: number): { w: string; s: number }[] {
  const ws = text.split(/\s+/).filter(Boolean);
  const weight = ws.map((w) => w.replace(/[^\w%']/g, '').length + 2);
  const total = weight.reduce((a, b) => a + b, 0) || 1;
  let t = start;
  return ws.map((w, i) => {
    const s = t;
    t += ((end - start) * weight[i]!) / total;
    return { w, s };
  });
}

/** The sentence playing at time t. */
export function lineAt(reel: Reel, t: number): number {
  const ls = reel.audio?.lines ?? [];
  let i = 0;
  while (i + 1 < ls.length && ls[i + 1]!.start <= t) i++;
  return Math.min(i, reel.lines.length - 1);
}

function TitleCard({ reel, onPlay }: { reel: Reel; onPlay?: () => void }) {
  const dark = DARK_SKY.has(reel.world);
  return (
    <div className={`reel-card${dark ? ' dark' : ''}`} style={{ '--sky': WORLD_SKY[reel.world] } as CSSProperties}>
      <p className="reel-card-kicker">{WORLD_LABEL[reel.world]} · {CAST_LABEL[reel.cast]}</p>
      <h2 className="reel-card-title">{reel.title}</h2>
      <p className="reel-card-q">{reel.sticker}</p>
      {onPlay ? (
        <button type="button" className="reel-play" onClick={onPlay}>
          <Play size={22} weight="fill" aria-hidden="true" /> Tap to play
        </button>
      ) : (
        <span className="reel-play" aria-hidden="true">
          <Play size={22} weight="fill" />
        </span>
      )}
    </div>
  );
}

export function ReelView({ story, active }: { story: Story; active: boolean }) {
  const reel = story.reel!;
  const audio = reel.audio!;
  const el = useRef<HTMLAudioElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dip = useRef<HTMLDivElement>(null);
  const engine = useRef<ReelEngine | null>(null);
  const analyser = useRef<{ a: AnalyserNode; buf: Uint8Array; ctx: AudioContext } | null>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [t, setT] = useState(0);
  const [poll, setPoll] = useState<'a' | 'b' | null>(() => readPoll(story.id));
  const reduce = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  const play = useCallback(() => {
    const a = el.current;
    if (!a) return;
    unlocked = true;
    setStarted(true);
    setEnded(false);
    // the voice level for the characters' acting: same-origin audio only, made once per element
    if (!analyser.current && typeof window.AudioContext === 'function') {
      try {
        const ctx = new AudioContext();
        const src = ctx.createMediaElementSource(a);
        const an = ctx.createAnalyser();
        an.fftSize = 512;
        src.connect(an);
        an.connect(ctx.destination);
        analyser.current = { a: an, buf: new Uint8Array(an.fftSize), ctx };
      } catch {
        analyser.current = null;
      }
    }
    void analyser.current?.ctx.resume?.();
    const p = a.play();
    if (p && typeof p.catch === 'function') p.catch(() => setPlaying(false));
    setPlaying(true);
  }, []);
  const pause = useCallback(() => {
    el.current?.pause();
    setPlaying(false);
  }, []);
  const seek = useCallback((s: number) => {
    const a = el.current;
    if (!a) return;
    a.currentTime = s;
    setT(s);
    setEnded(false);
    engine.current?.play(s);
  }, []);

  // off screen (or an overlay on top, or the app hidden): stop. Coming on screen after the first tap: start.
  useEffect(() => {
    if (!active) {
      pause();
      // the audio element goes with it: start over next time, with a fresh analyser for the new element
      void analyser.current?.ctx.close?.().catch(() => {});
      analyser.current = null;
      setStarted(false);
      setEnded(false);
      setT(0);
      return;
    }
    if (unlocked) play();
    const onHide = () => document.visibilityState === 'hidden' && pause();
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [active, play, pause]);

  // the engine: loaded and drawn only while this reel is on screen and has been started
  useEffect(() => {
    if (!active || !started || !canvas.current) return;
    let stop = false, raf = 0, last = performance.now();
    void import('./engine/engine')
      .then(({ ReelEngine }) => {
        if (stop || !canvas.current) return;
        const onCut = (_: number, place: boolean) => {
          if (!place || reduce || !dip.current) return;
          dip.current.classList.remove('on');
          void dip.current.offsetWidth;
          dip.current.classList.add('on');
        };
        engine.current = new ReelEngine(canvas.current, reel, { reduce, onCut });
        engine.current.play(el.current?.currentTime ?? 0);
        const loop = (now: number) => {
          if (stop) return;
          const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
          last = now;
          const at = el.current?.currentTime ?? 0;
          engine.current?.frame(dt, now, at, voiceLevel(at));
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch(() => {
        /* no WebGL or the chunk failed: the captions and the voice still play over the title card */
      });
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      engine.current?.dispose();
      engine.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, started, reel, reduce]);

  // the time for captions and the progress bar
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      setT(el.current?.currentTime ?? 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const lines = audio.lines;
  const i = lineAt(reel, t);
  const words = useMemo(() => {
    const l = lines[i];
    return l ? wordTimes(reel.lines[i]!.text, l.start, l.end) : [];
  }, [i, lines, reel]);
  let k = 0;
  while (k + 1 < words.length && words[k + 1]!.s <= t) k++;
  const chunk = Math.floor(k / 3) * 3;

  function voiceLevel(at: number): number {
    const an = analyser.current;
    if (an && !el.current?.paused) {
      an.a.getByteTimeDomainData(an.buf);
      let s = 0;
      for (const v of an.buf) {
        const d = (v - 128) / 128;
        s += d * d;
      }
      const lv = Math.min(1, Math.sqrt(s / an.buf.length) * 5);
      if (lv > 0) return lv;
    }
    // no analyser: pulse while a sentence is being spoken
    const l = lines[lineAt(reel, at)];
    return !el.current?.paused && l && at < l.end ? 0.35 + Math.abs(Math.sin(at * 17)) * 0.5 : 0;
  }

  const readStory = () => {
    pause();
    setDepth(story.id, 'short');
    setMode('read');
  };
  const choose = (v: 'a' | 'b') => {
    setPoll(v);
    writePoll(story.id, v);
  };
  const onStage = () => {
    if (!started || ended) return;
    if (playing) pause();
    else play();
  };

  const dark = DARK_SKY.has(reel.world);
  return (
    <section className={`reel${dark ? ' dark' : ''}`} aria-label={`Reel: ${reel.title}`} style={{ '--sky': WORLD_SKY[reel.world] } as CSSProperties}>
      {active && <audio ref={el} src={reelAudioUrl(story)} preload="auto" muted={muted} onEnded={() => { setPlaying(false); setEnded(true); }} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />}
      {active && started ? (
        <div className="reel-stage" onClick={onStage}>
          <canvas ref={canvas} className="reel-canvas" aria-hidden="true" />
          <div className="reel-dip" ref={dip} />
          {!ended && (
            <p className="reel-cap" aria-hidden="true">
              {words.slice(chunk, chunk + 3).map((w, j) => (
                <span key={chunk + j} className={chunk + j === k ? 'hot' : undefined}>{w.w} </span>
              ))}
            </p>
          )}
          {!playing && !ended && (
            <button type="button" className="reel-play centre" onClick={(e) => { e.stopPropagation(); play(); }} aria-label="Play">
              <Play size={26} weight="fill" aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <TitleCard reel={reel} onPlay={active ? play : undefined} />
      )}

      <div className="reel-top">
        <div className="reel-bar" role="group" aria-label="Sentences">
          {lines.map((l, j) => {
            const fill = t >= l.end ? 1 : t <= l.start ? 0 : (t - l.start) / Math.max(0.01, l.end - l.start);
            return (
              <button
                key={j}
                type="button"
                className="reel-seg"
                style={{ flexGrow: Math.max(0.5, l.end - l.start) }}
                aria-label={`Sentence ${j + 1} of ${lines.length}`}
                aria-current={j === i && started ? 'true' : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!active) return;
                  seek(l.start + 0.01);
                  if (!playing) play();
                }}
              >
                <i style={{ transform: `scaleX(${started ? fill : 0})` }} />
              </button>
            );
          })}
        </div>
        <div className="reel-actions">
          <button type="button" className="reel-pill" onClick={(e) => { e.stopPropagation(); readStory(); }}>
            <BookOpenText size={16} aria-hidden="true" /> Read the story
          </button>
          <button type="button" className="reel-icon" onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }} aria-label={muted ? 'Sound on' : 'Mute'} aria-pressed={muted}>
            {muted ? <SpeakerSlash size={18} aria-hidden="true" /> : <SpeakerHigh size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {ended && (
        <div className="reel-end" role="group" aria-label="Your answer">
          <p className="reel-end-q">{reel.sticker}</p>
          <div className="reel-poll">
            {(['a', 'b'] as const).map((v) => (
              <button key={v} type="button" className={`reel-opt${poll === v ? ' on' : ''}`} aria-pressed={poll === v} onClick={() => choose(v)}>
                {reel.poll[v]}
              </button>
            ))}
          </div>
          {poll && <p className="reel-end-note">Saved. Want the reasoning behind it?</p>}
          <div className="reel-end-row">
            <button type="button" className="reel-pill solid" onClick={readStory}>
              <BookOpenText size={16} aria-hidden="true" /> Read the story
            </button>
            <button type="button" className="reel-pill" onClick={() => { seek(0); play(); }}>
              <ArrowCounterClockwise size={16} aria-hidden="true" /> Replay
            </button>
          </div>
        </div>
      )}

      {/* the whole narration for screen readers (the captions above are decorative) */}
      <div className="sr-only">
        <h2>{reel.title}</h2>
        {reel.lines.map((l, j) => (
          <p key={j}>{l.text}</p>
        ))}
      </div>
    </section>
  );
}
