// Ask by voice (research/voice-ask-plan.md), owner only: the sheet behind the mic in the strip. Say (the
// browser's own speech recognition, live words) or type a topic or a headline. A story we already have opens
// at once, the other matches listed under it; otherwise an ask job finds an article and writes a quick
// version. The job lives in the app (useAskJob.ts), not in the sheet: it is stepped every 3 s while it is finding
// or writing whether or not the sheet is open, since the server only moves it on when we ask. A job still
// running is picked up when the app loads and when the sheet opens. The question is sent only to our
// /api/ask and never logged here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowSquareOut, Microphone, MicrophoneSlash } from '@phosphor-icons/react';
import { Sheet } from './Sheets';
import { ApiError } from '../api';
import { dictationSupported, startAsk, type AskJob } from '../ask';
import { running, type TrackedAsk } from '../useAskJob';

type View = { k: 'idle'; note?: string } | { k: 'looking' } | { k: 'matches'; opened: string; also: string[] } | { k: 'missing'; id?: string };

/** A quick story (`ask-…`) missing from the feed was replaced by the full one; any other missing story is an error. */
const replaced = (id?: string) => !!id && id.startsWith('ask-');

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

export function AskSheet({ onClose, openStory, loadUser, titleOf, job, track, clearJob }: {
  onClose: () => void;
  /** App.openStory: false when the story is not in the feed. */
  openStory: (id: string) => boolean;
  /** App.loadUser: merges stories published since the app loaded (incl. private ones). */
  loadUser: () => Promise<void>;
  titleOf: (id: string) => string | undefined;
  /** useAskJob: the job the app follows, a new one to follow, and forgetting a finished one */
  job: TrackedAsk | null;
  track: (job: AskJob) => Promise<void>;
  clearJob: () => void;
}) {
  const [view, setView] = useState<View>({ k: 'idle' });
  const [q, setQ] = useState('');
  const [canDictate, setCanDictate] = useState(dictationSupported);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const alive = useRef(true);
  const input = useRef<HTMLInputElement>(null);

  /** Stop listening and drop anything the recognizer still says (a late final result). */
  const quiet = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    r?.abort();
    setListening(false);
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
        if (rec.current !== r) return; // stopped or replaced: never overwrite what was typed since
        let t = '';
        for (let i = 0; i < e.results.length; i++) t += e.results[i]?.[0]?.transcript ?? '';
        setQ(t);
      };
      // no permission or no microphone: the text box is all there is, and no error to show
      r.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') setCanDictate(false);
      };
      r.onend = () => {
        if (rec.current !== r) return;
        rec.current = null;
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

  // listen straight away (the mic was the tap), unless there is a job to show
  useEffect(() => {
    alive.current = true;
    if (dictationSupported() && !job) listen();
    return () => {
      alive.current = false;
      const r = rec.current;
      rec.current = null;
      r?.abort();
    };
    // once, on open (the job at that moment decides)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // a job picked up after opening (resume) stops the listening
  useEffect(() => {
    if (job && rec.current) quiet();
  }, [job, quiet]);
  // leaving a finished job's result forgets it
  const jobNow = useRef(job);
  jobNow.current = job;
  useEffect(
    () => () => {
      const j = jobNow.current;
      if (j && !running(j)) clearJob();
    },
    [clearJob],
  );

  /** Open a story, fetching new ones first when it is not in the feed yet. */
  const open = useCallback(
    async (id: string) => {
      if (openStory(id)) return true;
      await loadUser();
      return openStory(id);
    },
    [openStory, loadUser],
  );

  const send = async () => {
    const text = q.trim();
    if (!text) return;
    quiet();
    setView({ k: 'looking' });
    try {
      const r = await startAsk(text);
      // a job is followed even when the sheet closed while "Looking…" (the app steps it)
      if ('job' in r) {
        if (alive.current) setView({ k: 'idle' });
        return void (await track(r.job));
      }
      if (!alive.current) return;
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

  const tryAgain = () => {
    clearJob();
    setView({ k: 'idle' });
    requestAnimationFrame(() => input.current?.focus());
  };
  const openReady = async (id: string) => {
    if (await open(id)) {
      clearJob();
      onClose();
    } else {
      clearJob();
      setView({ k: 'missing', id });
    }
  };

  const alsoTitled = view.k === 'matches' ? view.also.filter((id) => titleOf(id)) : [];

  let body;
  if (view.k === 'looking') {
    body = (
      <p className="ask-status" role="status">
        Looking in your stories…
      </p>
    );
  } else if (view.k === 'matches') {
    body = (
      <div className="ask-matches">
        <p className="ask-status" role="status">
          Opened <b>{titleOf(view.opened) ?? 'the story'}</b>
        </p>
        {alsoTitled.length > 0 && (
          <>
            <h3 className="sh3">Also about this:</h3>
            <ul className="ask-also">
              {alsoTitled.map((id) => (
                <li key={id}>
                  <button type="button" className="ask-also-row" onClick={() => void open(id).then((ok) => ok && onClose())}>
                    {titleOf(id)}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  } else if (view.k === 'missing' || job?.gone) {
    const id = view.k === 'missing' ? view.id : job?.storyId;
    body = (
      <>
        <p className="ask-status" role="status">
          {replaced(id) ? 'That quick version was replaced by the full story' : 'Something went wrong opening that story'}
        </p>
        <button type="button" className="pill ask-again" onClick={tryAgain}>
          Try other words
        </button>
      </>
    );
  } else if (job) {
    body = <JobStatus job={job} title={job.storyId ? titleOf(job.storyId) : undefined} onOpen={openReady} onRetry={tryAgain} />;
  } else {
    body = (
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
              if (rec.current) quiet();
              setQ(e.target.value);
            }}
            autoComplete="off"
          />
          {canDictate && (
            <button type="button" className={`icon-btn ask-mic${listening ? ' on' : ''}`} onClick={listening ? quiet : listen} aria-label={listening ? 'Stop listening' : 'Speak'} aria-pressed={listening}>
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
    );
  }
  return (
    <Sheet title="Ask for a story" onClose={onClose}>
      {body}
    </Sheet>
  );
}

function JobStatus({ job, title, onOpen, onRetry }: { job: AskJob; title?: string; onOpen: (id: string) => void; onRetry: () => void }) {
  const a = job.article;
  if (job.status === 'ready' && job.storyId) {
    const id = job.storyId;
    return (
      <div className="ask-job" role="status">
        <p className="ask-found">Your quick story is ready{title ? `: ${title}` : ''}</p>
        <button type="button" className="pill pill-solid ask-open" onClick={() => onOpen(id)}>
          Open it
        </button>
      </div>
    );
  }
  return (
    <div className="ask-job" role="status">
      {a ? (
        <p className="ask-found">
          Found: {a.title} — {a.publisher}
        </p>
      ) : job.status !== 'failed' ? (
        <p className="ask-status">No story on this yet. Looking for an article…</p>
      ) : null}
      {(job as TrackedAsk).unreachable ? (
        <p className="ask-status">Couldn&apos;t reach the server; open the mic to try again</p>
      ) : (
        job.status === 'writing' && <p className="ask-status">Writing a quick version…</p>
      )}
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
