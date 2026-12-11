// Beta welcome (owner request 2026-12-11): a cover page that says what the app is. A tester sees it
// every time they sign in with an invite link (/api/join redirects to /?welcome=1), and on any
// open before they've tapped "Start scrolling" once. The owner can see it at /?welcome=1.
import { useEffect, useRef } from 'react';
import { ArrowFatUp, Flame, HandSwipeLeft } from '@phosphor-icons/react';

const SEEN_KEY = 'pmds:welcomed';

function seen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markWelcomed() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* private mode: shown again next open, which is harmless */
  }
}

/** Show the welcome: always after an invite link, and for a tester who hasn't started yet. */
export function shouldWelcome(o: { param: boolean; role: 'owner' | 'tester'; seen?: boolean }): boolean {
  return o.param || (o.role === 'tester' && !(o.seen ?? seen()));
}

/** Reads ?welcome and removes it from the address bar, so a reload doesn't show it again. */
export function takeWelcomeParam(): boolean {
  const url = new URL(location.href);
  if (!url.searchParams.has('welcome')) return false;
  url.searchParams.delete('welcome');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  return true;
}

export function Welcome({ name, onStart }: { name?: string; onStart: () => void }) {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div className="welcome-inner">
        <p className="welcome-eyebrow">
          <img src="/favicon.svg" alt="" width={22} height={22} />
          PM Doomscroller <span className="welcome-beta">Beta</span>
        </p>
        <h1 id="welcome-title" className="welcome-h">
          {name ? <span className="welcome-hi">Welcome {name}!</span> : null}
          Doomscroll, but you come out a sharper PM.
        </h1>
        <p className="welcome-lede">The day's top product and tech stories, each turned into a short deck you swipe through. New ones land at 8 a.m. and 6 p.m. Pacific.</p>

        <ol className="welcome-steps">
          <li>
            <span className="welcome-ico" aria-hidden="true">
              <ArrowFatUp size={20} weight="fill" />
            </span>
            <span>
              <strong>Swipe up for the next story</strong>
              Newest first, a few minutes each.
            </span>
          </li>
          <li>
            <span className="welcome-ico" aria-hidden="true">
              <HandSwipeLeft size={20} weight="fill" />
            </span>
            <span>
              <strong>Swipe sideways through the slides</strong>
              A mind map of the big idea, the numbers, and what a PM would do with it.
            </span>
          </li>
          <li>
            <span className="welcome-ico" aria-hidden="true">
              <Flame size={20} weight="fill" />
            </span>
            <span>
              <strong>Play as you go</strong>
              Quick checks earn XP and keep your streak alive.
            </span>
          </li>
          <li className="welcome-duck">
            <span className="welcome-ico" aria-hidden="true">
              🐣
            </span>
            <span>
              <strong>Tell the duckling anything</strong>
              Tap the duckling in the bottom-left corner to send a note: a confusing slide, a bug, an idea. It's saved with the slide you're on, and every note gets read.
            </span>
          </li>
        </ol>

        <button ref={start} className="pill pill-solid welcome-go" onClick={onStart}>
          Start scrolling
        </button>
        <p className="welcome-fine">You're one of a few early testers. Thank you for helping shape it.</p>
      </div>
    </div>
  );
}
