// The owner's ask job (ask by voice, research/voice-ask-plan.md), kept by the app rather than the ask sheet:
// the server only moves a job on when we step it, so it is stepped while it runs whether or not the sheet is
// open (components/AskSheet.tsx draws it).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';
import { openAsk, stepAsk, type AskJob } from './ask';

export const ASK_POLL_MS = 3000;
/** Step errors in a row before the app stops stepping (until the sheet opens again). */
export const ASK_MAX_ERRORS = 5;

/**
 * The ask job the app follows. `gone`: it was ready but its story is not in the feed. `unreachable`: the
 * last ASK_MAX_ERRORS steps failed, so stepping stopped until the sheet opens again.
 */
export type TrackedAsk = AskJob & { gone?: boolean; unreachable?: boolean };

export const running = (j: AskJob) => j.status === 'finding' || j.status === 'writing';

/**
 * The owner's ask job, stepped every 3 s while it is finding or writing, open sheet or not. When it is ready:
 * with the sheet open, the new stories are loaded and the quick story opens; with the sheet closed, the
 * story joins the feed (no jump) and a toast names it, and the sheet shows it with "Open it" next time.
 * A failure with the sheet closed is a toast. After ASK_MAX_ERRORS step errors in a row stepping stops and
 * the sheet says so; opening the sheet starts it again. Nothing runs when `enabled` is false (testers, audit mode).
 */
export function useAskJob(o: {
  enabled: boolean;
  sheetOpen: boolean;
  loadUser: () => Promise<void>;
  openStory: (id: string) => boolean;
  notify: (text: string) => void;
  /** a story's first heading, read after loadUser (so from the app's current list, not a render's) */
  titleOf: (id: string) => string | undefined;
  closeSheet: () => void;
}) {
  const [job, setJob] = useState<TrackedAsk | null>(null);
  const deps = useRef(o);
  deps.current = o;
  const jobRef = useRef(job);
  jobRef.current = job;
  const errors = useRef(0);

  const handle = useCallback(async (next: AskJob) => {
    const d = deps.current;
    errors.current = 0;
    if (running(next)) return setJob(next);
    if (next.status === 'failed') {
      setJob(next);
      if (!d.sheetOpen) d.notify("Couldn't make that story; open the mic to see why");
      return;
    }
    await d.loadUser();
    const now = deps.current;
    const id = next.storyId;
    if (now.sheetOpen) {
      if (id && now.openStory(id)) {
        setJob(null);
        now.closeSheet();
        now.notify('Quick version; the full story comes with the next run');
      } else setJob({ ...next, gone: true });
      return;
    }
    const h = id ? now.titleOf(id) : undefined;
    if (!h) return setJob({ ...next, gone: true });
    setJob(next);
    now.notify(`Your quick story is ready: ${h}`);
  }, []);

  // pick up a job still running (after a reload), on load and whenever the sheet opens
  const resume = useCallback(() => {
    openAsk()
      .then((j) => {
        if (j && running(j) && !jobRef.current) setJob(j);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (o.enabled) resume();
  }, [o.enabled, resume]);
  useEffect(() => {
    if (!o.enabled || !o.sheetOpen) return;
    const j = jobRef.current;
    if (!j) resume();
    else if (j.unreachable) {
      // stepping stopped after errors in a row: opening the sheet tries again
      errors.current = 0;
      setJob({ ...j, unreachable: false });
    }
  }, [o.enabled, o.sheetOpen, resume]);

  // one step every 3 s, the next only after the last one answered; stops at ready or failed
  useEffect(() => {
    if (!o.enabled || !job || !running(job) || job.unreachable) return;
    const id = job.id;
    let stopped = false;
    const t = setTimeout(async () => {
      try {
        const next = await stepAsk(id);
        if (!stopped) await handle(next);
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && e.status === 404) return setJob(null);
        errors.current += 1;
        // a hiccup: try again in 3 s; after ASK_MAX_ERRORS in a row, stop until the sheet opens again
        setJob((j) => (j ? { ...j, ...(errors.current >= ASK_MAX_ERRORS ? { unreachable: true } : {}) } : j));
      }
    }, ASK_POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [o.enabled, job, handle]);

  const clear = useCallback(() => setJob(null), []);
  return { job, track: handle, clear };
}
