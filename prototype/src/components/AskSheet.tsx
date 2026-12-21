// Ask by voice (research/voice-ask-plan.md), owner only: the sheet behind the mic in the strip. Say (the
// browser's own speech recognition, live words) or type a topic or a headline. A story we already have opens
// at once, the other matches listed under it; otherwise an ask job finds an article and writes a quick
// version, polled every 3 s while it is finding or writing, and opened when it is ready. A job still running
// is picked up again when the sheet opens. The question is sent only to our /api/ask and never logged here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowSquareOut, Microphone, MicrophoneSlash } from '@phosphor-icons/react';
import { Sheet } from './Sheets';
import { ApiError } from '../api';
import { dictationSupported, openAsk, startAsk, stepAsk, type AskJob } from '../ask';
import { useStore } from '../store';

export const ASK_POLL_MS = 3000;

type View =
  | { k: 'idle'; note?: string }
  | { k: 'looking' }
  | { k: 'matches'; opened: string; also: string[] }
  | { k: 'job'; job: AskJob }
  | { k: 'replaced' };

// The Web Speech API is not in TypeScript's DOM types: the parts used here.
type Recognition = {
  interimResults: boolean;
  continuous: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;
const recognitionCtor = (): RecognitionCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const running = (j: AskJob) => j.status === 'finding' || j.status === 'writing';

export function AskSheet({ onClose, openStory, loadUser, titleOf }: {
  onClose: () => void;
  /** App.openStory: false when the story is not in the feed. */
  openStory: (id: string) => boolean;
  /** App.loadUser: merges stories published since the app loaded (incl. private ones). */
  loadUser: () => Promise<void>;
  titleOf: (id: string) => string | undefined;
}) {
  const { notify } = useStore();
  const [view, setView] = useState<View>({ k: 'idle' });
  const [q, setQ] = useState('');
  const [canDictate, setCanDictate] = useState(dictationSupported);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const alive = useRef(true);
  const input = useRef<HTMLInputElement>(null);

  const stopListening = useCallback(() => {
    rec.current?.stop();
  }, []);
  const listen = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return setCanDictate(false);
    try {
      const r = new Ctor();
      r.interimResults = true;
      r.continuous = false;
      r.lang = navigator.language || 'en-US';
      r.onresult = (e) => {
        let t = '';
        for (let i = 0; i < e.results.length; i++) t += e.results[i]?.[0]?.transcript ?? '';
        setQ(t);
      };
      // no permission or no microphone: the text box is all there is, and no error to show
      r.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') setCanDictate(false);
      };
      r.onend = () => {
        if (rec.current === r) rec.current = null;
        if (alive.current) setListening(false);
      };
      rec.current = r;
      r.start();
      setListening(true);
    } catch {
      rec.current = null;
      setListening(false);
      setCanDictate(false);
    }
  }, []);

  // open: listen straight away (the mic was the tap), and pick up a job still running from before
  useEffect(() => {
    alive.current = true;
    if (dictationSupported()) listen();
    openAsk()
      .then((job) => {
        if (!job || !alive.current || !running(job)) return;
        rec.current?.abort();
        setView((v) => (v.k === 'idle' ? { k: 'job', job } : v));
      })
      .catch(() => {});
    return () => {
      alive.current = false;
      rec.current?.abort();
      rec.current = null;
    };
  }, [listen]);

  /** Open a story, fetching new ones first when it is not in the feed yet. */
  const open = useCallback(
    async (id: string) => {
      if (openStory(id)) return true;
      await loadUser();
      return openStory(id);
    },
    [openStory, loadUser],
  );

  const take = useCallback(
    async (job: AskJob) => {
      if (job.status !== 'ready') return setView({ k: 'job', job });
      await loadUser();
      if (!alive.current) return;
      if (job.storyId && openStory(job.storyId)) {
        onClose();
        notify('Quick version; the full story comes with the next run');
      } else setView({ k: 'replaced' });
    },
    [loadUser, openStory, notify, onClose],
  );
  // the poll reads the latest `take` without restarting its 3 s wait whenever the app re-renders
  const takeRef = useRef(take);
  takeRef.current = take;

  const send = async () => {
    const text = q.trim();
    if (!text) return;
    rec.current?.abort();
    setView({ k: 'looking' });
    try {
      const r = await startAsk(text);
      if (!alive.current) return;
      if ('job' in r) return void (await take(r.job));
      for (const id of r.match) {
        if (await open(id)) {
          if (!alive.current) return;
          const also = r.match.filter((x) => x !== id);
          return also.length ? setView({ k: 'matches', opened: id, also }) : onClose();
        }
      }
      setView({ k: 'idle', note: "That story isn't in your feed right now." });
    } catch (e) {
      if (!alive.current) return;
      // 429: the daily limit or the monthly cap, in the server's words
      setView({ k: 'idle', note: e instanceof ApiError && e.status === 429 && e.message ? e.message : "Couldn't ask just now. Try again." });
    }
  };

  // poll while the job is finding or writing: one step every 3 s, the next only after the last one answered
  useEffect(() => {
    if (view.k !== 'job' || !running(view.job)) return;
    const id = view.job.id;
    let stopped = false;
    const t = setTimeout(async () => {
      try {
        const job = await stepAsk(id);
        if (!stopped) await takeRef.current(job);
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && e.status === 404) setView({ k: 'idle', note: "That request is gone. Try again." });
        else setView((v) => ({ ...v })); // a hiccup: try again in 3 s
      }
    }, ASK_POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [view]);

  const tryAgain = () => {
    setView({ k: 'idle' });
    requestAnimationFrame(() => input.current?.focus());
  };

  return (
    <Sheet title="Ask for a story" onClose={onClose}>
      {view.k === 'idle' && (
        <>
          <p className="sheet-lede">{listening ? 'Listening…' : 'Say a topic or a headline'}</p>
          <form
            className="submit-form ask-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <label htmlFor="ask-in" className="sr-only">Topic or headline</label>
            <input
              id="ask-in"
              ref={input}
              type="text"
              enterKeyHint="send"
              placeholder="Type a topic or a headline"
              value={q}
              onChange={(e) => {
                if (listening) stopListening();
                setQ(e.target.value);
              }}
              autoComplete="off"
            />
            {canDictate && (
              <button type="button" className={`icon-btn ask-mic${listening ? ' on' : ''}`} onClick={listening ? stopListening : listen} aria-label={listening ? 'Stop listening' : 'Speak'} aria-pressed={listening}>
                {listening ? <MicrophoneSlash size={20} aria-hidden="true" /> : <Microphone size={20} aria-hidden="true" />}
              </button>
            )}
            <button className="pill pill-solid" type="submit" disabled={!q.trim()}>
              Ask
            </button>
          </form>
          {view.note && (
            <p className="ask-note" role="status">
              {view.note}
            </p>
          )}
        </>
      )}
      {view.k === 'looking' && (
        <p className="ask-status" role="status">
          Looking in your stories…
        </p>
      )}
      {view.k === 'matches' && (
        <div className="ask-matches">
          <p className="ask-status" role="status">
            Opened <b>{titleOf(view.opened) ?? 'the story'}</b>
          </p>
          <h3 className="sh3">Also about this:</h3>
          <ul className="ask-also">
            {view.also.map((id) => {
              const t = titleOf(id);
              return t ? (
                <li key={id}>
                  <button type="button" className="ask-also-row" onClick={() => void open(id).then((ok) => ok && onClose())}>
                    {t}
                  </button>
                </li>
              ) : null;
            })}
          </ul>
        </div>
      )}
      {view.k === 'job' && <JobStatus job={view.job} onRetry={tryAgain} />}
      {view.k === 'replaced' && (
        <>
          <p className="ask-status" role="status">
            That quick version was replaced by the full story
          </p>
          <button type="button" className="pill ask-again" onClick={tryAgain}>
            Try other words
          </button>
        </>
      )}
    </Sheet>
  );
}

function JobStatus({ job, onRetry }: { job: AskJob; onRetry: () => void }) {
  const a = job.article;
  return (
    <div className="ask-job" role="status">
      {a ? (
        <p className="ask-found">
          Found: {a.title} — {a.publisher}
        </p>
      ) : job.status !== 'failed' ? (
        <p className="ask-status">No story on this yet. Looking for an article…</p>
      ) : null}
      {job.status === 'writing' && <p className="ask-status">Writing a quick version…</p>}
      {job.status === 'failed' && (
        <>
          <p className="ask-status">{job.reason || "Couldn't make a quick version."}</p>
          {a && (
            <a className="pill ask-link" href={a.url} target="_blank" rel="noopener noreferrer">
              Read the article <ArrowSquareOut size={16} aria-hidden="true" />
            </a>
          )}
          <button type="button" className="pill ask-again" onClick={onRetry}>
            Try other words
          </button>
        </>
      )}
    </div>
  );
}
