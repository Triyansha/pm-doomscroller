// Owner only: invite beta testers by personal link, see their time in the app, turn them off
// (docs/superpowers/specs/2026-12-10-beta-invites-design.md).
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy } from '@phosphor-icons/react';
import { Sheet } from './Sheets';
import { addTester, listTesters, newTesterLink, testerDays, turnOffTester, type TesterDay, type TesterRow } from '../api';

/** 0 → "none", under a minute → "<1 min", else "12 min" or "1 h 5 min". */
export function spent(ms: number): string {
  if (ms <= 0) return 'none';
  const min = Math.floor(ms / 60_000);
  if (min < 1) return '<1 min';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
}

function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return 'not opened yet';
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (min < 10) return 'active now';
  if (min < 60) return `seen ${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `seen ${h} h ago`;
  const d = Math.round(h / 24);
  return `seen ${d} day${d === 1 ? '' : 's'} ago`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function LinkBox({ name, link }: { name: string; link: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => {
    copy(link).then(setCopied);
  }, [link]);
  return (
    <div className="tester-link" role="status">
      <p>
        {copied ? 'Copied' : 'Here is'} <strong>{name}</strong>'s link. Send it to them; it signs them in on the device where they open it.
        It is shown only now. If it gets lost, make a new link.
      </p>
      <code>{link}</code>
      <button className="pill" onClick={() => copy(link).then(setCopied)}>
        <Copy size={16} aria-hidden="true" /> Copy link
      </button>
    </div>
  );
}

function DaysView({ tester, onBack }: { tester: TesterRow; onBack: () => void }) {
  const [days, setDays] = useState<TesterDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    testerDays(tester.id).then(setDays, () => setFailed(true));
  }, [tester.id]);
  return (
    <>
      <button className="pill tester-back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> All testers
      </button>
      <h3 className="tester-name">{tester.name}</h3>
      {!days ? (
        <p className="cost-fore">{failed ? 'Could not load the days.' : 'Loading.'}</p>
      ) : (
        <table className="cost-table">
          <thead>
            <tr>
              <th>Day</th>
              <th className="num">Time in app</th>
              <th className="num">Stories finished</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>{new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                <td className="num">{spent(d.ms)}</td>
                <td className="num">{d.finished || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export function TestersSheet({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<TesterRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ name: string; link: string } | null>(null);
  const [armed, setArmed] = useState<string | null>(null); // the tester whose "Turn off" was tapped once
  const [open, setOpen] = useState<TesterRow | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => listTesters().then(setRows, () => setFailed(true)), []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try {
      await f();
      await load();
    } catch {
      setErr('That did not work. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (open) {
    return (
      <Sheet title="Beta testers" onClose={onClose}>
        <DaysView tester={open} onBack={() => setOpen(null)} />
      </Sheet>
    );
  }

  return (
    <Sheet title="Beta testers" onClose={onClose}>
      <form
        className="submit-form tester-form"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n || busy) return;
          act(async () => {
            const r = await addTester(n);
            setMade({ name: n, link: r.link });
            setName('');
          });
        }}
      >
        <label htmlFor="tester-name" className="sr-only">
          Tester's name
        </label>
        <input id="tester-name" placeholder="Tester's name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <button className="pill pill-solid" disabled={busy || !name.trim()}>
          Create link
        </button>
      </form>
      {made && <LinkBox name={made.name} link={made.link} />}
      {err && <p className="cost-fore" role="alert">{err}</p>}

      {!rows ? (
        <p className="cost-fore">{failed ? 'Could not load the testers.' : 'Loading.'}</p>
      ) : rows.length === 0 ? (
        <p className="cost-fore">No testers yet. Type a name above to make their personal link.</p>
      ) : (
        <ul className="testers">
          {rows.map((t) => (
            <li key={t.id} className={t.revokedAt ? 'tester off' : 'tester'}>
              <button className="tester-main" onClick={() => setOpen(t)} aria-label={`${t.name}: time in the app by day`}>
                <span className="tester-name">{t.name}</span>
                <span className="tester-stat">
                  {spent(t.weekMs)} this week · {spent(t.totalMs)} in all
                </span>
                <span className="tester-stat">
                  {t.finished} {t.finished === 1 ? 'story' : 'stories'} finished · {t.activeDays} {t.activeDays === 1 ? 'day' : 'days'} active ·{' '}
                  {t.revokedAt ? 'turned off' : ago(t.lastSeenAt)}
                </span>
              </button>
              <div className="tester-actions">
                <button
                  className="pill"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      const link = await newTesterLink(t.id);
                      setMade({ name: t.name, link });
                    })
                  }
                >
                  {t.revokedAt ? 'Turn on (new link)' : 'New link'}
                </button>
                {!t.revokedAt && (
                  <button
                    className={armed === t.id ? 'pill pill-danger' : 'pill'}
                    disabled={busy}
                    onClick={() => {
                      if (armed !== t.id) return setArmed(t.id);
                      setArmed(null);
                      act(() => turnOffTester(t.id));
                    }}
                  >
                    {armed === t.id ? 'Tap again to turn off' : 'Turn off'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="cost-fore tester-note">Testers can read, play and send feedback. They can't add links or PDFs, and never see your private stories or spending.</p>
    </Sheet>
  );
}
