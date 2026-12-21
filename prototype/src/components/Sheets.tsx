import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  X,
  ArrowSquareOut,
  LinkSimple,
  Flame,
  Trophy,
  CheckCircle,
  WarningCircle,
  Copy,
  Clock,
  BookmarkSimple,
  Lightning,
  Medal,
  FilePdf,
  PaperPlaneTilt,
  ArrowRight,
  Trash,
  Coins,
  UsersThree,
  BookOpenText,
} from '@phosphor-icons/react';
import { useDialog } from '../dialog';
import { parsePdf } from '../pdf';
import { failureReason, rejectionMessage, sendErrorMessage } from '../pdf-reasons';
import { sourceHref } from '../source-url';
import { listJobs, retryJob, sendPdf, deletePdf, fetchReader, ApiError, type ReaderPayload, postSubmit, submitFailure, listSubmissions, type SubmissionRow, type Job, type JobState, fetchCost, fetchRunDetail, type RunDetail, fetchMetrics } from '../api';
import type { Story } from '../types';
import { companyBySlug } from '../data/companies';
import { Logo } from './Logo';
import { LEVELS, TZ, levelOf, useStore } from '../store';
import { localDay } from '../../../shared/events';
import { rankReason, skillStats } from '../../../shared/rank';
import { BADGES, COMPETENCY_BADGE_AT } from '../../../shared/rules';
import type { WeeklyMetrics } from '../../../shared/metrics';
import { isOfflineSubmit, onFlushed, pending } from '../sync';
import { nextRunLabel } from '../../../shared/schedule';
import type { CostPayload, CostLine } from '../../../shared/cost';
import { SKILL_LABEL } from '../data/skills';
import { Page } from './Chrome';
import { savedSlides } from '../feed-nav';
import { setDepth } from '../depth';

const STEPS: { key: JobState; label: string }[] = [
  { key: 'queued', label: 'Sent' },
  { key: 'reading', label: 'Reading' },
  { key: 'writing', label: 'Writing' },
  { key: 'checking', label: 'Checking' },
  { key: 'ready', label: 'Ready' },
];
function stepClass(state: JobState, i: number) {
  if (state === 'failed') return i === 0 ? 'done' : 'fail';
  const at = STEPS.findIndex((x) => x.key === state);
  return i < at || state === 'ready' ? 'done' : i === at ? 'now' : '';
}
/** The tracker line when the server sent no step note. PDF stories are written in a batch: minutes, not seconds. */
const STEP_NOTE: Record<JobState, string> = {
  queued: 'Sent',
  reading: 'Reading your PDF',
  writing: 'Writing your story (this can take a few minutes)',
  checking: 'Checking it against the editorial rules',
  ready: 'Ready in your feed',
  failed: 'Could not make a story',
};

/** "Your PDFs": one five-step tracker per file, with Open the story, Try again and Delete (confirmed here, in the sheet). */
export function PdfJobList({ jobs, onOpenStory, onRetry, onDelete }: {
  jobs: Job[];
  onOpenStory: (storyId: string) => void;
  onRetry: (hash: string) => Promise<unknown>;
  onDelete: (hash: string) => Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const remove = async (hash: string) => {
    setDeleting(true);
    setFailed(null);
    try {
      await onDelete(hash);
      setConfirming(null);
    } catch {
      setFailed(hash);
    } finally {
      setDeleting(false);
    }
  };
  if (jobs.length === 0) return <p className="empty">Nothing sent yet.</p>;
  return (
    <ul className="jobs">
      {jobs.map((j) => {
        const note = j.note || STEP_NOTE[j.state];
        return (
          <li key={j.hash}>
            <div className="job-head">
              <FilePdf size={20} weight="duotone" aria-hidden="true" />
              <strong>{j.title}</strong>
            </div>
            <ol className={`steps st-${j.state}`} aria-label={`Progress: ${note}`}>
              {STEPS.map((st, i) => (
                <li key={st.key} className={stepClass(j.state, i)}>
                  <span className="step-dot" aria-hidden="true" />
                  <span>{st.label}</span>
                </li>
              ))}
            </ol>
            <p className="job-note" aria-live="polite">
              {j.state === 'failed' ? <WarningCircle size={14} /> : j.state === 'ready' ? <CheckCircle size={14} weight="fill" /> : <span className="spinner" aria-hidden="true" />}
              {note}
              {j.state === 'ready' && j.slides ? `: ${j.slides} slides` : ''}
            </p>
            {confirming === j.hash ? (
              <div className="pdf-confirm" role="group" aria-label={`Delete ${j.title}?`}>
                <p>Delete this PDF? The file is removed for good. Stories made from it stay in your feed, marked "source deleted".</p>
                {failed === j.hash && (
                  <p className="st-invalid" aria-live="polite">Couldn't delete it. Try again in a moment.</p>
                )}
                <div className="job-actions">
                  <button className="pill" onClick={() => (setConfirming(null), setFailed(null))} disabled={deleting}>
                    Cancel
                  </button>
                  <button className="pill pill-danger" onClick={() => remove(j.hash)} disabled={deleting}>
                    <Trash size={14} aria-hidden="true" /> {deleting ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="job-actions">
                {j.state === 'ready' && j.storyId && (
                  <button className="pill pill-solid" onClick={() => onOpenStory(j.storyId!)}>
                    Open the story <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </button>
                )}
                {j.state === 'failed' && (
                  <>
                    <span className="job-reason">{failureReason(j.error)}</span>
                    <button className="pill" onClick={() => void onRetry(j.hash).catch(() => {})}>
                      Try again
                    </button>
                  </>
                )}
                <button className="pill pill-quiet" onClick={() => (setConfirming(j.hash), setFailed(null))} aria-label={`Delete ${j.title}`}>
                  Delete
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  return (
    <div className="sheet-scrim" onClick={onClose}>
      <div className={`sheet${wide ? ' sheet-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} weight="bold" />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

const fmt = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function CompanySheet({ slug, stories, onClose, onOpenStory }: { slug: string; stories: Story[]; onClose: () => void; onOpenStory: (id: string) => void }) {
  const c = companyBySlug(slug);
  const own = stories.filter((s) => s.source.publisherSlug === slug);
  const about = stories.filter((s) => s.source.publisherSlug !== slug && (s.subjects.includes(slug) || s.mentions?.includes(slug)));
  const Row = ({ s }: { s: Story }) => (
    <li>
      <button className="story-row" onClick={() => onOpenStory(s.id)}>
        <span className="row-title">{s.slides[0].h}</span>
        <span className="row-meta">
          <span>{s.source.publisher}</span>
          <time>{fmt(s.source.date)}</time>
          <span>{s.slides.length} slides</span>
        </span>
      </button>
    </li>
  );
  return (
    <Sheet title={c?.name || slug} onClose={onClose}>
      <div className="co-head">
        <Logo slug={slug} size={40} />
        <div>
          <p className="co-mission">{c?.mission}</p>
          {c?.missionUrl && (
            <a className="cite" href={c.missionUrl} target="_blank" rel="noreferrer">
              Mission source <ArrowSquareOut size={12} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
      <h3 className="sh3">From {c?.name || slug}</h3>
      {own.length ? <ul className="rows">{own.map((s) => <Row key={s.id} s={s} />)}</ul> : <p className="empty">No first-party stories in the prototype yet. The primary sources below feed the full build.</p>}
      <h3 className="sh3">Independent coverage that mentions {c?.name || slug}</h3>
      {about.length ? <ul className="rows">{about.map((s) => <Row key={s.id} s={s} />)}</ul> : <p className="empty">Nothing yet.</p>}
      {c?.links?.length ? (
        <>
          <h3 className="sh3">Primary sources</h3>
          <ul className="link-list">
            {c.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noreferrer">
                  {l.label} <ArrowSquareOut size={12} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Sheet>
  );
}

/** How long an iframe may take to fire `load` before the open-original fallback shows (PRD R1 AC2). */
export const FRAME_FALLBACK_MS = 4000;

type ReaderState = { s: 'loading' } | { s: 'ok'; data: ReaderPayload } | { s: 'external'; auto: boolean };

/**
 * "Read the full original" under the source's policy (PRD R1): iframe (mode A), reader (mode B,
 * owner-only sanitised text from /api/reader) or external (mode C: a new tab plus an
 * `opened_external` event). A reader source whose text is gone (410) or link-out only (403)
 * falls back to external.
 */
export function ReaderSheet({ story, onClose }: { story: Story; onClose: () => void }) {
  const src = story.source;
  const { record } = useStore();
  const href = sourceHref(src.url);
  const sameOrigin = href !== null && new URL(href).origin === location.origin;
  const policy = src.embedPolicy;
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [rd, setRd] = useState<ReaderState>(
    policy === 'reader' && href ? { s: 'loading' } : { s: 'external', auto: false });
  const recorded = useRef(false);

  useEffect(() => {
    if (policy !== 'reader' || !href) return;
    let live = true;
    fetchReader(src.url).then(
      (data) => live && setRd({ s: 'ok', data }),
      (e) => live && setRd({ s: 'external', auto: e instanceof ApiError && [403, 404, 410].includes(e.status) }),
    );
    return () => {
      live = false;
    };
  }, [policy, href, src.url]);

  useEffect(() => {
    if (policy !== 'iframe' || !href || loaded) return;
    const t = setTimeout(() => setSlow(true), FRAME_FALLBACK_MS);
    return () => clearTimeout(t);
  }, [policy, href, loaded]);

  const external = !!href && (policy === 'external' || (policy === 'reader' && rd.s === 'external'));
  const auto = policy === 'external' || (rd.s === 'external' && rd.auto);
  const logEvent = useCallback(() => {
    if (recorded.current) return;
    recorded.current = true;
    record('opened_external', { storyId: story.id, payload: { url: src.url } });
  }, [record, story.id, src.url]);
  useEffect(() => {
    if (!external || !auto || !href || recorded.current) return;
    // a popup blocker returns null: the button below then opens it and records the event
    if (window.open(href, '_blank')) logEvent();
  }, [external, auto, href, logEvent]);

  const data = rd.s === 'ok' ? rd.data : null;
  const paywall = data?.paywall ?? (src.paywall && src.paywall !== 'free' ? src.paywall : undefined);
  const host = href ? new URL(href).hostname.replace('www.', '') : '';
  const readOn = (cls: string) =>
    href && (
      <a className={cls} href={href} target="_blank" rel="noopener noreferrer" onClick={logEvent}>
        Read on {policy === 'reader' ? src.publisher : host} <ArrowSquareOut size={13} aria-hidden="true" />
      </a>
    );
  return (
    <Sheet title={src.title} onClose={onClose} wide>
      <div className="reader-bar">
        {policy === 'reader' && src.publisherSlug && <Logo slug={src.publisherSlug} size={20} />}
        <span>
          {src.publisher}
          {(data?.author ?? src.author) ? `, ${data?.author ?? src.author}` : ''}
        </span>
        <time>{fmt((data?.date ?? src.date).slice(0, 10))}</time>
        {paywall && <span className="tag">{paywall === 'partial' ? 'Partly paywalled' : 'Paywalled'}</span>}
        {href && (
          <a className="pill" href={href} target="_blank" rel="noopener noreferrer" onClick={external ? logEvent : undefined}>
            Open original <ArrowSquareOut size={13} aria-hidden="true" />
          </a>
        )}
      </div>
      {!href ? (
        <div className="reader-blocked reader-deleted">
          <WarningCircle size={22} aria-hidden="true" />
          <p>Source deleted. The quotes in this story are all that is kept.</p>
        </div>
      ) : policy === 'iframe' ? (
        <div className="reader-frame">
          {!loaded && !slow && <p className="empty">Loading the original…</p>}
          {slow && !loaded && (
            <div className="reader-blocked reader-slow">
              <WarningCircle size={22} aria-hidden="true" />
              <p>The original is slow to load, or {src.publisher} blocks being framed.</p>
              {readOn('pill pill-solid')}
            </div>
          )}
          <iframe src={href} title={src.title} onLoad={() => setLoaded(true)} {...(sameOrigin ? {} : { sandbox: 'allow-scripts allow-same-origin allow-popups' })} />
        </div>
      ) : data ? (
        <article className="reader-text">
          {readOn('pill pill-solid reader-cta')}
          <div className="reader-body" dangerouslySetInnerHTML={{ __html: data.html }} />
          {readOn('pill pill-solid reader-cta')}
        </article>
      ) : rd.s === 'loading' ? (
        <p className="empty">Loading the text…</p>
      ) : (
        <div className="reader-blocked">
          <WarningCircle size={22} aria-hidden="true" />
          <p>{src.publisher} doesn't allow its pages inside other apps, so this one opens in your browser. Your place in the feed is saved.</p>
          {readOn('pill pill-solid')}
        </div>
      )}
    </Sheet>
  );
}

type Note = { status: SubmissionRow['status'] | 'offline'; text: string };
/** Links pasted offline that have not reached the server yet (the outbox's submit_local events). */
const offlineLinks = (): { id: string; url: string; at: string }[] =>
  pending().filter(isOfflineSubmit).map((e) => ({ id: e.id, url: String(e.payload!.url), at: e.ts }));

export function SubmitSheet({ onClose, onOpenStory }: { knownUrls?: string[]; onClose: () => void; onOpenStory: (id: string) => void }) {
  const { record, notify } = useStore();
  const [log, setLog] = useState<SubmissionRow[] | null>(null);
  const [waiting, setWaiting] = useState(offlineLinks);
  const refreshLog = useCallback(() => listSubmissions().then(setLog).catch(() => {}), []);
  useEffect(() => {
    refreshLog();
  }, [refreshLog]);
  // a flush replays offline links: drop the ones that were sent and show their server rows
  useEffect(
    () =>
      onFlushed(() => {
        setWaiting(offlineLinks());
        refreshLog();
      }),
    [refreshLog],
  );
  const queueOffline = (url: string): Note => {
    record('submit_local', { payload: { url, status: 'offline' } });
    setWaiting(offlineLinks());
    notify('Saved on this device');
    return { status: 'offline', text: 'You are offline. Saved on this device and sent when you are back online.' };
  };
  const submit = async (url: string): Promise<Note> => {
    try {
      const r = await postSubmit(url);
      refreshLog();
      if (r.status === 'queued') notify('Queued for next run');
      return { status: r.status, text: r.reason || (r.status === 'queued' ? `Queued for the next ingestion run (${nextRunLabel()}).` : r.status) };
    } catch (e) {
      const f = submitFailure(e);
      return f.offline ? queueOffline(url) : { status: 'invalid', text: f.message };
    }
  };
  const [tab, setTab] = useState<'link' | 'pdf'>('link');
  const [open, setOpen] = useState<string | null>(null);
  const [v, setV] = useState('');
  const [last, setLast] = useState<Note | null>(null);
  const [picked, setPicked] = useState<Awaited<ReturnType<typeof parsePdf>> | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pdfMsg, setPdfMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [drag, setDrag] = useState(false);
  const refresh = useCallback(() => listJobs().then((j) => (setJobs(j), setOffline(false))).catch(() => setOffline(true)), []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const active = jobs.some((j) => !['ready', 'failed'].includes(j.state));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [active, refresh]);
  const takeFile = async (f?: File | null) => {
    if (!f) return;
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return setPdfMsg({ ok: false, text: 'That file is not a PDF.' });
    if (f.size > 50 * 1024 * 1024) return setPdfMsg({ ok: false, text: 'PDFs up to 50 MB for now.' });
    setBusy(true);
    setPdfMsg(null);
    try {
      const d = await parsePdf(f);
      if (d.words < 40) setPdfMsg({ ok: false, text: 'This PDF has almost no text. If it is scanned images, it needs OCR before it can become a story.' });
      setPicked(d);
    } catch {
      setPdfMsg({ ok: false, text: "Couldn't read that PDF." });
    } finally {
      setBusy(false);
    }
  };
  const sendPicked = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const r = await sendPdf(picked);
      setPdfMsg(
        r.kind === 'rejected'
          ? { ok: false, text: rejectionMessage(r.reason) }
          : r.kind === 'duplicate'
            ? { ok: false, text: `Already sent: ${picked.title}. Its progress is below.` }
            : { ok: true, text: `Sent. Writing a story from ${picked.title}. This can take a few minutes.` },
      );
      if (r.kind !== 'rejected') setPicked(null);
      refresh();
    } catch (e) {
      setPdfMsg({ ok: false, text: sendErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Add to your library" onClose={onClose}>
      <div className="seg-tabs" role="tablist" aria-label="What are you adding?">
        <button role="tab" aria-selected={tab === 'link'} className={tab === 'link' ? 'on' : ''} onClick={() => setTab('link')}>
          <LinkSimple size={16} aria-hidden="true" /> Link
        </button>
        <button role="tab" aria-selected={tab === 'pdf'} className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>
          <FilePdf size={16} aria-hidden="true" /> PDF
        </button>
      </div>
      {tab === 'link' ? (
        <>
          <p className="sheet-lede">Paste an article or a whole publication. It's picked up in the next run ({nextRunLabel()}), kept in your registry for future runs, and written into the library's Markdown directory.</p>
          <form
            className="submit-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!v.trim()) return;
              const url = v;
              setV('');
              void submit(url).then(setLast);
            }}
          >
            <label htmlFor="url-in" className="sr-only">Article or publication URL</label>
            <LinkSimple size={18} aria-hidden="true" />
            <input id="url-in" type="url" inputMode="url" placeholder="https://" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" />
            <button className="pill pill-solid" type="submit">Queue</button>
          </form>
          {last && (
            <p className={`submit-result st-${last.status === 'offline' ? 'queued' : last.status}`} aria-live="polite">
              {last.status === 'queued' || last.status === 'ingested' || last.status === 'offline' ? <CheckCircle size={16} weight="fill" /> : last.status === 'duplicate' ? <Copy size={16} /> : <WarningCircle size={16} />}
              {last.text}
            </p>
          )}
          <h3 className="sh3">Ingestion log</h3>
          {(log?.length ?? 0) + waiting.length === 0 ? (
            <p className="empty">{log ? 'Nothing submitted yet.' : 'Loading the log…'}</p>
          ) : (
            <ul className="log">
              {waiting.map((x) => (
                <li key={x.id}>
                  <span className="log-st st-queued">waiting</span>
                  <span className="log-url">{x.url}</span>
                  <time>{new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
                </li>
              ))}
              {(log ?? []).map((x) => {
                const n = x.stories?.length ?? 0;
                const shown = open === x.id;
                return (
                  <li key={x.id}>
                    <span className={`log-st st-${x.status}`}>{x.status}</span>
                    <span className="log-url">
                      {x.url}
                      {x.reason ? <span className="muted"> {x.reason}</span> : null}
                      {x.commitSha ? <code className="muted"> {x.commitSha.slice(0, 7)}</code> : null}
                    </span>
                    <time>{new Date(x.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
                    {n ? (
                      <button
                        className={`log-stories${shown ? ' on' : ''}`}
                        aria-expanded={shown}
                        aria-label={`${shown ? 'Hide' : 'Show'} ${n} ${n === 1 ? 'story' : 'stories'} from this link`}
                        onClick={() => setOpen(shown ? null : x.id)}
                      >
                        <BookOpenText size={16} aria-hidden="true" /> {n}
                      </button>
                    ) : (
                      <span />
                    )}
                    {shown && (
                      <ul className="rows log-rows">
                        {x.stories!.map((st) => (
                          <li key={st.id}>
                            <button className="story-row" onClick={() => onOpenStory(st.id)}>
                              <span className="row-title">{st.title}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <>
          <p className="sheet-lede">Add research you can't link to: a paid report, a deck, an internal memo. Send it and you get a full story, mind map and all. It stays private to you.</p>
          {!picked ? (
            <label
              className={`drop${drag ? ' on' : ''}${busy ? ' busy' : ''}`}
              onDragOver={(e) => (e.preventDefault(), setDrag(true))}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                takeFile(e.dataTransfer.files[0]);
              }}
            >
              <FilePdf size={30} weight="duotone" aria-hidden="true" />
              <span>{busy ? 'Reading your PDF…' : 'Choose a PDF or drop it here'}</span>
              <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { takeFile(e.target.files?.[0]); e.target.value = ""; }} disabled={busy} />
            </label>
          ) : (
            <div className="picked">
              <div className="picked-head">
                <FilePdf size={26} weight="duotone" aria-hidden="true" />
                <div>
                  <strong>{picked.title}</strong>
                  <span className="muted">
                    {picked.pages} pages, {picked.words.toLocaleString()} words{picked.pdfDate ? `, dated ${picked.pdfDate}` : ''}
                  </span>
                </div>
              </div>
              {picked.preview && <p className="pdf-preview">{picked.preview.slice(0, 260)}…</p>}
              <div className="picked-actions">
                <button className="pill" onClick={() => setPicked(null)} disabled={busy}>
                  Remove
                </button>
                <button className="pill pill-solid" onClick={sendPicked} disabled={busy || offline}>
                  <PaperPlaneTilt size={15} weight="fill" aria-hidden="true" />
                  {busy ? 'Sending…' : 'Send'}
                </button>
              </div>
            </div>
          )}
          {pdfMsg && (
            <p className={`submit-result ${pdfMsg.ok ? 'st-queued' : 'st-duplicate'}`} aria-live="polite">
              {pdfMsg.ok ? <CheckCircle size={16} weight="fill" /> : <WarningCircle size={16} />}
              {pdfMsg.text}
            </p>
          )}
          {offline && <p className="empty">Can't reach the server right now. Your PDFs will show here once it's back.</p>}
          <h3 className="sh3">Your PDFs</h3>
          <PdfJobList jobs={jobs} onOpenStory={onOpenStory} onRetry={(h) => retryJob(h).then(refresh)} onDelete={(h) => deletePdf(h).then(refresh)} />
        </>
      )}
      <p className="sim-note">{tab === 'pdf' ? 'Your PDF is stored privately and only you see the story. Claude writes it with the same writing guide and checks as every other story.' : 'Simulated in the prototype: links are kept on this device and no run picks them up yet. In the full build the cloud job reads this registry at 8 a.m. and 6 p.m. Pacific.'}</p>
    </Sheet>
  );
}

export const SHORTCUTS: [string, string][] = [
  ['j / ArrowDown', 'Next story'],
  ['k / ArrowUp', 'Previous story'],
  ['l / ArrowRight', 'Next slide'],
  ['h / ArrowLeft', 'Previous slide'],
  ['b', 'Save or unsave the slide on screen'],
  ['o', 'Open the full source'],
  ['m', 'Jump to the mind map'],
  ['?', 'Show this list'],
  ['Esc', 'Close a sheet'],
];

export function ShortcutSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Keyboard shortcuts" onClose={onClose}>
      <dl className="shortcuts">
        {SHORTCUTS.map(([k, d]) => (
          <div key={k} className="shortcut">
            <dt>
              <kbd>{k}</kbd>
            </dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}

const LINE_LABEL: Record<CostLine, string> = {
  story: 'Story writing',
  triage: 'Triage and scoring',
  retry: 'Retries',
  pdf: 'PDF stories',
  backfill: 'Backfill',
  hosting: 'Hosting',
  ask: 'Ask by voice',
};

function RunDetailView({ id, runKey, onBack }: { id: string; runKey: string; onBack: () => void }) {
  const [d, setD] = useState<RunDetail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchRunDetail(id).then(setD, () => setFailed(true));
  }, [id]);
  return (
    <div className="run-detail">
      <button className="chip" onClick={onBack}>Back to the spend</button>
      <h3 className="sh3">Run {runKey}</h3>
      {failed && <p className="cost-fore">Could not load this run.</p>}
      {!d && !failed && <p className="cost-fore">Loading.</p>}
      {d && (
        <>
          <p className="cost-fore">
            {d.run.status}, ${Number(d.run.counts.usd ?? 0).toFixed(2)} spent, {d.run.counts.published ?? 0} published
          </p>
          <h4 className="sh3">Budget decision</h4>
          <p className="cost-fore">
            {d.budget ? `Level ${d.budget.level}, ${d.budget.stories} stories. ${d.budget.reason}` : 'No decision recorded yet.'}
          </p>
          <h4 className="sh3">Discarded stories</h4>
          {d.discarded.length === 0 ? (
            <p className="cost-fore">None.</p>
          ) : (
            <ul className="log">
              {d.discarded.map((x, i) => (
                <li key={x.storyId ?? i}>
                  <span className="log-st">{x.status.replace('_', ' ')}</span>
                  <span className="log-url">{x.rules.join(', ') || 'no rule recorded'}</span>
                </li>
              ))}
            </ul>
          )}
          <h4 className="sh3">Log</h4>
          <pre className="run-log">{d.log || 'Empty.'}</pre>
        </>
      )}
    </div>
  );
}

export function CostSheet({ onClose }: { onClose: () => void }) {
  const [cost, setCost] = useState<CostPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<{ id: string; runKey: string } | null>(null);
  useEffect(() => {
    fetchCost().then((c) => (c ? setCost(c) : setFailed(true)));
  }, []);
  if (!cost) {
    return (
      <Sheet title="This month's spend" onClose={onClose}>
        <p className="cost-fore">{failed ? 'Could not load the spend.' : 'Loading.'}</p>
      </Sheet>
    );
  }
  const pct = Math.min(1, cost.mtd / cost.cap);
  return (
    <Sheet title="This month's spend" onClose={onClose}>
      {open ? (
        <RunDetailView id={open.id} runKey={open.runKey} onBack={() => setOpen(null)} />
      ) : (
        <>
          <div className="cost-top">
            <div className="cost-num">
              <span>${cost.mtd.toFixed(2)}</span>
              <small>of ${cost.cap} budget</small>
            </div>
            <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={cost.cap} aria-valuenow={+cost.mtd.toFixed(2)} aria-label="Monthly spend against budget">
              <span style={{ transform: `scaleX(${pct})` }} />
              <i style={{ left: `${Math.min(100, (cost.forecast / cost.cap) * 100)}%` }} title="Forecast" />
            </div>
            <p className="cost-fore">
              Forecast for the month: <strong>${cost.forecast.toFixed(2)}</strong>
            </p>
            {cost.nextRunPlan && <p className="cost-fore">{cost.nextRunPlan}{cost.lastRunNote ? ` ${cost.lastRunNote}` : ''}</p>}
          </div>
          <table className="cost-table">
            <thead>
              <tr>
                <th>Line</th>
                <th className="num">Month to date</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(LINE_LABEL) as CostLine[]).map((k) => (
                <tr key={k}>
                  <td>{LINE_LABEL[k]}</td>
                  <td className="num">${(cost.byLine[k] ?? 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="sh3">Recent runs</h3>
          {cost.runs.length === 0 ? (
            <p className="cost-fore">No runs yet.</p>
          ) : (
            <ul className="log">
              {cost.runs.map((r) => (
                <li key={r.id}>
                  <button className="story-row" onClick={() => setOpen({ id: r.id, runKey: r.runKey })}>
                    <span className="log-st">{r.runKey}</span>
                    <span className="log-url">{r.published} published</span>
                    <span className="num">${r.usd.toFixed(2)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Sheet>
  );
}

const DAY_MS = 86_400_000;
/** Pacific dates for the last 7 days, oldest first, ending at `now`'s date. */
export function last7Days(now: Date, tz: string): string[] {
  return Array.from({ length: 7 }, (_, i) => localDay(new Date(now.getTime() - (6 - i) * DAY_MS), tz));
}
const mins = (ms: number) => Math.round(ms / 60_000);

function TimeBlock() {
  const { time } = useStore().s;
  const days = last7Days(new Date(), TZ);
  const vals = days.map((d) => mins(time.byDay[d] ?? 0));
  const max = Math.max(10, ...vals);
  const avg = time.sessions ? mins(time.totalMs / time.sessions) : 0;
  const hours = Math.round(time.totalMs / 360_000) / 10;
  const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  return (
    <section aria-labelledby="time-h">
      <h3 className="sh3" id="time-h">Time</h3>
      <div className="prof-top">
        <div className="prof-stat"><strong>{vals[6]}</strong><span>min today</span></div>
        <div className="prof-stat"><strong>{avg}</strong><span>min per session</span></div>
        <div className="prof-stat"><strong>{hours}</strong><span>hours in total</span></div>
      </div>
      <svg className="time-chart" viewBox="0 0 280 90" role="img" aria-label={`Active minutes, last 7 days: ${days.map((d, i) => `${label(d)} ${vals[i]}`).join(', ')}`}>
        {vals.map((v, i) => {
          const h = Math.max(v ? 2 : 0, (v / max) * 64);
          return (
            <g key={days[i]}>
              <rect x={i * 40 + 8} y={70 - h} width={24} height={h} rx={3} fill="currentColor" />
              <text x={i * 40 + 20} y={85} textAnchor="middle" fontSize="11" fill="currentColor">{label(days[i]!)}</text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>Active minutes per day, last 7 days</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Minutes</th></tr></thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d}><th scope="row">{d}</th><td>{vals[i]}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const pct = (n: number | null) => (n === null ? 'none yet' : `${Math.round(n * 100)}%`);
const one = (n: number | null) => (n === null ? 'none yet' : String(Math.round(n * 10) / 10));

/** PRD §2.1 weekly metrics, folded from the event log by GET /api/metrics. Offline: says so. */
function WeekBlock() {
  const [m, setM] = useState<WeeklyMetrics | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetchMetrics().then((r) => live && setM(r));
    return () => {
      live = false;
    };
  }, []);
  const rows: [string, string][] = m
    ? [
        ['Return days', `${m.returnDays} of 7`],
        ['Cases per day', one(m.casesPerDay)],
        ['Slides per session', one(m.slidesPerSession)],
        ['Self-check pass rate', m.selfCheck.total ? `${pct(m.selfCheck.rate)} (${m.selfCheck.passed} of ${m.selfCheck.total})` : 'none yet'],
        ['Bookmarks revisited', m.bookmarks.made ? `${m.bookmarks.revisited} of ${m.bookmarks.made}` : 'none yet'],
        ['Time in app', `${mins(m.timeMs)} min`],
      ]
    : [];
  return (
    <section aria-labelledby="week-h">
      <h3 className="sh3" id="week-h">This week</h3>
      {m ? (
        <dl className="week-metrics">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="empty">{m === undefined ? 'Loading your week.' : 'Your weekly numbers need a connection.'}</p>
      )}
    </section>
  );
}

export function ProfileSheet({ stories, onClose, onOpenStory, onOpenCost, onOpenTesters }: { stories: Story[]; onClose: () => void; onOpenStory: (id: string, slide?: number) => void; onOpenCost?: () => void; onOpenTesters?: () => void }) {
  const { s, reset } = useStore();
  const lv = levelOf(s.xp);
  const streak = s.streak;
  const stats = skillStats(stories, s);
  const skills = Object.entries(SKILL_LABEL).map(([k, label]) => ({ k, label, finished: stats[k]?.finished ?? 0, answered: stats[k]?.answered ?? 0, accuracy: stats[k]?.accuracy ?? null }));
  // one row per saved slide (owner, 2026-12-15); a bookmark from before is the story's first slide
  const saved = savedSlides(s.bookmarks, (id) => stories.find((x) => x.id === id));
  const inProgress = stories.filter((x) => s.doneSlides[x.id]?.length && !s.finished[x.id]);
  const badges = Object.entries(BADGES).filter(([k]) => !k.startsWith('comp-') || s.achievements.includes(k));
  return (
    <Page title="Your progress" onClose={onClose} className="profile-page">
      <div className="prof-top">
        <div className="prof-stat">
          <Flame size={22} weight="fill" aria-hidden="true" />
          <strong>{streak}</strong>
          <span>day streak</span>
        </div>
        <div className="prof-stat">
          <Lightning size={22} weight="fill" aria-hidden="true" />
          <strong>{s.xp}</strong>
          <span>xp</span>
        </div>
        <div className="prof-stat">
          <Trophy size={22} weight="fill" aria-hidden="true" />
          <strong>{Object.keys(s.finished).length}</strong>
          <span>cases done</span>
        </div>
      </div>
      <div className="level">
        <span>{lv.name}</span>
        <div className="meter small" aria-hidden="true">
          <span style={{ transform: `scaleX(${lv.pct})` }} />
        </div>
        <span className="muted">{lv.next ? `${lv.next.xp - s.xp} xp to ${lv.next.name}` : 'Top level'}</span>
      </div>
      <p className="sheet-lede rank-reason">{rankReason(s, stories)}</p>
      {/* the spend page moved here from the top bar (owner feedback 2026-12-09) */}
      {onOpenCost && (
        <button className="pill cost-link" onClick={onOpenCost}>
          <Coins size={16} weight="bold" aria-hidden="true" />
          Spending this month
        </button>
      )}
      {onOpenTesters && (
        <button className="pill cost-link testers-link" onClick={onOpenTesters}>
          <UsersThree size={16} weight="bold" aria-hidden="true" />
          Beta testers
        </button>
      )}
      <WeekBlock />
      <TimeBlock />
      <h3 className="sh3">Skill map</h3>
      <p className="sheet-lede">Cases you have finished and how often your call-it answers land, per skill. A badge comes at {COMPETENCY_BADGE_AT} cases.</p>
      <ul className="skills">
        {skills.map((x) => (
          <li key={x.k}>
            <span>{x.label}</span>
            <span className="skill-bar" role="img" aria-label={`${x.finished} of ${COMPETENCY_BADGE_AT} cases for the badge`}>
              <span style={{ transform: `scaleX(${Math.min(1, x.finished / COMPETENCY_BADGE_AT)})` }} />
            </span>
            <span className="skill-num">
              {x.finished} {x.finished === 1 ? 'case' : 'cases'}, {x.accuracy === null ? 'no calls yet' : `${Math.round(x.accuracy * 100)}% calls right`}
            </span>
          </li>
        ))}
      </ul>
      {inProgress.length > 0 && (
        <>
          <h3 className="sh3">Pick up where you left off</h3>
          <ul className="rows">
            {inProgress.map((x) => (
              <li key={x.id}>
                <button className="story-row" onClick={() => onOpenStory(x.id, s.slidePos[x.id])}>
                  <span className="row-title">{x.slides[0].h}</span>
                  <span className="row-meta">
                    <Clock size={12} aria-hidden="true" />
                    <span>Slide {(s.slidePos[x.id] || 0) + 1} of {x.slides.length}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="sh3">Saved</h3>
      {saved.length ? (
        <ul className="rows">
          {saved.map((x) => (
            <li key={x.key}>
              <button className="story-row saved-row" onClick={() => { if (x.story.short?.length) setDepth(x.story.id, x.short ? 'short' : 'deep'); onOpenStory(x.story.id, x.index); }}>
                <BookmarkSimple size={14} weight="fill" aria-hidden="true" />
                <span className="row-title">{x.story.slides[x.index]!.h}</span>
                <span className="row-meta">
                  <span>
                    Slide {x.index + 1} of {x.story.slides.length}
                    {x.index > 0 ? ` · ${x.story.slides[0]!.h}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">Tap the bookmark on any slide.</p>
      )}
      <h3 className="sh3">Badges</h3>
      <ul className="badges">
        {badges.map(([k, label]) => (
          <li key={k} className={s.achievements.includes(k) ? 'got' : ''}>
            <Medal size={18} weight={s.achievements.includes(k) ? 'fill' : 'regular'} aria-hidden="true" />
            <span>{label}</span>
          </li>
        ))}
      </ul>
      <p className="sim-note">Levels: {LEVELS.map((l) => l.name).join(', ')}. Progress syncs between your devices.</p>
      <div className="profile-actions">
        {/* M1 AC5: every event you've made, as a JSON file */}
        <a className="pill" href="/api/export" download>
          Export my data
        </a>
        <button className="pill" onClick={() => confirm('Reset all prototype progress?') && reset()}>
          Reset prototype progress
        </button>
      </div>
      <button className="pill pill-solid keep-going" onClick={onClose}>
        Keep scrolling
      </button>
    </Page>
  );
}

