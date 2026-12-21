// The owner's ask job (ask by voice, research/voice-ask-plan.md), kept by the app rather than the ask sheet:
// the server only moves a job on when we step it, so it is stepped while it runs whether or not the sheet is
// open (components/AskSheet.tsx draws it).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';
import { openAsk, stepAsk, type AskJob } from './ask';

export const ASK_POLL_MS = 3000;

/** The ask job the app follows. `gone`: it was ready but its quick story is no longer in the feed. */
export type TrackedAsk = AskJob & { gone?: boolean };

export const running = (j: AskJob) => j.status === 'finding' || j.status === 'writing';

/**
 * The owner's ask job, stepped every 3 s while it is finding or writing, open sheet or not. When it is ready:
 * with the sheet open, the new stories are loaded and the quick story opens; with the sheet closed, the
 * story joins the feed (no jump) and a toast names it, and the sheet shows it with "Open it" next time.
 * A failure with the sheet closed is a toast. Nothing runs when `enabled` is false (testers, audit mode).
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

  const handle = useCallback(async (next: AskJob) => {
    const d = deps.current;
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
    if (o.enabled && o.sheetOpen && !jobRef.current) resume();
  }, [o.enabled, o.sheetOpen, resume]);

  // one step every 3 s, the next only after the last one answered; stops at ready or failed
  useEffect(() => {
    if (!o.enabled || !job || !running(job)) return;
    const id = job.id;
    let stopped = false;
    const t = setTimeout(async () => {
      try {
        const next = await stepAsk(id);
        if (!stopped) await handle(next);
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && e.status === 404) setJob(null);
        else setJob((j) => (j ? { ...j } : j)); // a hiccup: try again in 3 s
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
