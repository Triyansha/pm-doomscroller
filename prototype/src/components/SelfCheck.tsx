import { useState } from 'react';
import { ArrowRight, CheckCircle, ListChecks } from '@phosphor-icons/react';
import type { Story } from '../types';
import { Sheet } from './Sheets';
import { useStore } from '../store';

export type CheckKey = 'explain' | 'alternative' | 'evidence' | 'mindChange';

export const CHECKS: { key: CheckKey; label: string; branch: 'decision' | 'tradeoff' | 'evidence' | null }[] = [
  { key: 'explain', label: 'I can explain the decision', branch: 'decision' },
  { key: 'alternative', label: 'I can defend the alternative', branch: 'tradeoff' },
  { key: 'evidence', label: "I can name the evidence and what's unproven", branch: 'evidence' },
  { key: 'mindChange', label: 'I know what would change my mind', branch: null }, // -> the opinion slide
];

/**
 * Where an unticked box sends you: the slide the story's own mind map points to for that branch type
 * (decision -> decision, alternative -> tradeoff, evidence -> evidence), or the opinion slide for
 * "what would change my mind". null when this story's map has no such branch.
 */
export function jumpIndex(story: Story, key: CheckKey): number | null {
  const c = CHECKS.find((x) => x.key === key)!;
  if (!c.branch) {
    const i = story.slides.findIndex((s) => s.kind === 'opinion');
    return i < 0 ? null : i;
  }
  const map = story.slides.find((s) => s.kind === 'mindmap');
  if (!map || map.kind !== 'mindmap') return null;
  const target = map.branches.find((b) => b.type === c.branch)?.target;
  const i = story.slides.findIndex((s) => s.id === target);
  return i < 0 ? null : i;
}

/** The debate-ready self-check: a button on the opinion slide that opens a four-box sheet (S3). */
export function SelfCheck({ story, onJump }: { story: Story; onJump: (slideIndex: number) => void }) {
  const { record, s } = useStore();
  const [open, setOpen] = useState(false);
  const [ticks, setTicks] = useState<Record<CheckKey, boolean>>({ explain: false, alternative: false, evidence: false, mindChange: false });
  const [sent, setSent] = useState<Record<CheckKey, boolean> | null>(null);
  const before = s.selfchecks?.[story.id];
  const close = () => setOpen(false);
  const submit = () => {
    record('selfcheck', { storyId: story.id, payload: { ...ticks } });
    setSent({ ...ticks });
  };
  const missed = sent ? CHECKS.filter((c) => !sent[c.key]) : [];
  return (
    <>
      <button
        className="pill selfcheck-open"
        onClick={() => {
          setSent(null);
          setOpen(true);
        }}
      >
        <ListChecks size={16} aria-hidden="true" />
        Debate-ready?{before && [before.explain, before.alternative, before.evidence, before.mindChange].every(Boolean) ? ' Done' : ''}
      </button>
      {open && (
        <Sheet title="Are you debate-ready?" onClose={close}>
          {!sent ? (
            <form
              className="selfcheck"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <p className="sheet-lede">Tick what you could do out loud, with no notes.</p>
              {CHECKS.map((c) => (
                <label key={c.key} className="sc-row">
                  <input type="checkbox" checked={ticks[c.key]} onChange={(e) => setTicks((t) => ({ ...t, [c.key]: e.target.checked }))} />
                  <span>{c.label}</span>
                </label>
              ))}
              <button type="submit" className="pill pill-solid sc-submit">
                Submit
              </button>
            </form>
          ) : (
            <div className="selfcheck">
              {missed.length === 0 ? (
                <p className="sc-result">
                  <CheckCircle size={20} weight="fill" aria-hidden="true" /> Debate-ready. All four.
                </p>
              ) : (
                <>
                  <p className="sc-result">Not yet. Revisit the parts you left unticked.</p>
                  {missed.map((c) => {
                    const i = jumpIndex(story, c.key);
                    return i === null ? null : (
                      <button
                        key={c.key}
                        className="sc-jump"
                        onClick={() => {
                          close();
                          onJump(i);
                        }}
                      >
                        <span>
                          {c.label}
                          <small>Slide {i + 1}: {story.slides[i]!.h}</small>
                        </span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    );
                  })}
                </>
              )}
              <button className="pill sc-submit" onClick={close}>
                Close
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
