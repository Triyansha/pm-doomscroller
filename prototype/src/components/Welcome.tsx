// Beta welcome (owner request 2026-12-11): a cover page that says what the app is. A tester sees it
// every time they sign in with an invite link (/api/join redirects to /?welcome=<their name>), and on any
// open before they've tapped "Let's scroll" once. The owner can see it at /?welcome=1.
import { useEffect, useRef } from 'react';
import { ArrowUp } from '@phosphor-icons/react';
import { Strip } from './Chrome';

const SEEN_KEY = 'pmds:welcomed';
const MENU_KEY = 'pmds:menu-seen';

/** The first-run hint at the menu goes once the menu has been opened (glass D1). */
export function menuSeen(): boolean {
  try {
    return localStorage.getItem(MENU_KEY) === '1';
  } catch {
    return false;
  }
}
export function markMenuSeen() {
  try {
    localStorage.setItem(MENU_KEY, '1');
  } catch {
    /* private mode: the hint shows again on the next welcome */
  }
}

const STEPS: [string, string][] = [
  ['👆', 'Swipe up for the next story'],
  ['👉', 'Swipe sideways through slides'],
  ['☰', 'Companies, filters and your streak are in the menu, top right'],
  ['🐣', 'Tap the duckling to tell us anything'],
];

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

/**
 * Reads ?welcome=<tester's name> and removes it from the address bar, so a reload doesn't show it
 * again. null: no welcome asked for; '' : a welcome with no name (?welcome=1, the owner's preview).
 */
export function takeWelcomeParam(): string | null {
  const url = new URL(location.href);
  const v = url.searchParams.get('welcome');
  if (v === null) return null;
  url.searchParams.delete('welcome');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  return v === '1' ? '' : v.trim().slice(0, 60);
}

export function Welcome({ name, onStart }: { name?: string; onStart: () => void }) {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      {/* the strip as it will be, so the hint can point at its menu button */}
      <Strip inert className="welcome-strip" />
      {!menuSeen() && (
        <p className="welcome-hint glass thick band-dark">
          <span>Companies, filters and your streak live in this menu.</span>
          <ArrowUp size={16} weight="bold" aria-hidden="true" />
        </p>
      )}
      <div className="welcome-inner">
        <p className="welcome-eyebrow">
          <img src="/favicon.svg" alt="" width={22} height={22} />
          PM Doomscroller <span className="welcome-beta">Beta</span>
        </p>
        <h1 id="welcome-title" className="welcome-h">
          {name ? <span className="welcome-hi">Welcome {name}!</span> : null}
          Doomscrolling, but make it PM.
        </h1>
        <p className="welcome-lede">Top tech stories as bite-size decks.</p>

        <ul className="welcome-steps">
          {STEPS.map(([ico, text]) => (
            <li key={text} className={ico === '🐣' ? 'welcome-duck' : ico === '☰' ? 'welcome-menu' : undefined}>
              <span className="welcome-ico" aria-hidden="true">
                {ico}
              </span>
              {text}
            </li>
          ))}
        </ul>

        <button ref={start} className="pill pill-solid welcome-go" onClick={onStart}>
          Let's scroll
        </button>
        {/* hidden once it's opened from the home screen (styles.css) */}
        <p className="welcome-fine welcome-install">
          Tip: open this link in your phone's browser, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. It'll sit on your phone like an app.
        </p>
      </div>
    </div>
  );
}
