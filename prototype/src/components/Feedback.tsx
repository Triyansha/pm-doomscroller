// Floating feedback button (owner request 2026-12-09): a small hovering emoji that opens a box for
// a quick note. Each note is saved with where the owner was (story, slide, screen) and reviewed
// with Claude at the end of the day (docs/backlog.md).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Sheet } from './Sheets';

/** section: on a company page with a business model, the section in view ("Money map"). */
export type FeedbackContext = { screen: string; storyId?: string; slideId?: string; slideIndex?: number; theme?: string; section?: string };

const DRAFT_KEY = 'pmds-feedback-draft';
const readDraft = () => {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
};
const writeDraft = (v: string) => {
  try {
    if (v) localStorage.setItem(DRAFT_KEY, v);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable: the draft just isn't kept */
  }
};

export async function sendFeedback(text: string, context: FeedbackContext, f: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await f('/api/feedback', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, context }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export function FeedbackButton({ onOpen, hidden, className = 'fb-fab', style }: { onOpen: () => void; hidden: boolean; className?: string; style?: CSSProperties }) {
  if (hidden) return null;
  return (
    <button className={className} style={style} onClick={onOpen} aria-label="Send feedback" title="Send feedback">
      <span aria-hidden="true">🐣</span>
    </button>
  );
}

export function FeedbackSheet({ context, onClose }: { context: FeedbackContext; onClose: () => void }) {
  const [text, setText] = useState(readDraft);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => area.current?.focus(), []);
  useEffect(() => writeDraft(text), [text]);
  useEffect(() => {
    if (state !== 'sent') return;
    const t = setTimeout(onClose, 900);
    return () => clearTimeout(t);
  }, [state, onClose]);

  const where = context.storyId ? `story slide ${(context.slideIndex ?? 0) + 1}` : context.screen.startsWith('company:') ? `the ${context.screen.slice(8)} page${context.section ? `, ${context.section}` : ''}` : context.screen;
  const submit = async () => {
    const v = text.trim();
    if (!v || state === 'sending') return;
    setState('sending');
    if (await sendFeedback(v, context)) {
      setText('');
      writeDraft('');
      setState('sent');
    } else setState('failed');
  };

  return (
    <Sheet title="Feedback" onClose={onClose}>
      {state === 'sent' ? (
        <p className="fb-done" role="status">
          Got it, thanks! 🐣
        </p>
      ) : (
        <form
          className="fb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="sheet-lede">Anything you'd change, love or want next. It's saved with where you are ({where}).</p>
          <label className="sr-only" htmlFor="fb-text">
            Your feedback
          </label>
          <textarea
            id="fb-text"
            ref={area}
            className="fb-text"
            rows={5}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit();
            }}
            placeholder="This slide was confusing because…"
          />
          {state === 'failed' && (
            <p className="fb-err" role="alert">
              Couldn't send. Your note is kept here; try again when you're online.
            </p>
          )}
          <div className="fb-actions">
            <button type="submit" className="pill pill-solid" disabled={!text.trim() || state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Send'}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
