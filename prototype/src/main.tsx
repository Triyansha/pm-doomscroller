import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import App from './App';
import { fetchFeed } from './api';
import { gateDecision, hasUnlockMarker } from './gate';
import { auditRequest, fetchAuditStory, withoutAuditToken } from './audit';
import { STORIES } from './data/stories';
import { newestFirst } from '../../shared/rank';
import { shouldWelcome, takeWelcomeParam } from './components/Welcome';
import './styles.css';

const ROLE_KEY = 'pmds:role';
function lastRole(): 'owner' | 'tester' {
  try {
    // a tester's first open is always online (the invite link), so 'tester' is stored before any
    // offline open; unknown means the owner. The server refuses owner-only calls from testers anyway.
    return localStorage.getItem(ROLE_KEY) === 'tester' ? 'tester' : 'owner';
  } catch {
    return 'owner';
  }
}
function rememberRole(role: 'owner' | 'tester') {
  try {
    localStorage.setItem(ROLE_KEY, role);
  } catch {
    /* private mode: nothing stored */
  }
}

const root = createRoot(document.getElementById('root')!);

// Private app: the owner opens /?key=<OWNER_KEY> once per browser; /api/unlock sets the cookie.
const key = new URLSearchParams(location.search).get('key');
// Layout-audit mode (audit.ts): /?audit=<storyId>&token=<t> renders only that pending story, read-only.
const audit = auditRequest(location.search);
if (key) {
  location.replace(`/api/unlock?key=${encodeURIComponent(key)}`);
} else if (audit) {
  history.replaceState(null, '', withoutAuditToken(location.href));
  fetchAuditStory(audit).then((story) => {
    if (!story) {
      root.render(
        <main className="private-card">
          <p>Audit: story {audit.id} is not pending.</p>
        </main>,
      );
      return;
    }
    root.render(
      <StrictMode>
        <StoreProvider stories={[story]} readOnly>
          <App stories={[story]} audit />
        </StoreProvider>
      </StrictMode>,
    );
  });
} else {
  fetchFeed().then((feed) => {
    const gate = gateDecision({ feed: feed.kind, markerPresent: hasUnlockMarker(document.cookie), dev: import.meta.env.DEV });
    if (gate === 'private') {
      const off = feed.kind === 'locked' && feed.message === 'This invite was turned off';
      root.render(
        <main className="private-card">
          <p>{off ? 'This invite was turned off. Ask for a new link if you think that is a mistake.' : 'This is a private app.'}</p>
        </main>,
      );
      return;
    }
    // The role from the last good feed, so an offline tester never sees the owner's controls.
    const role = feed.kind === 'ok' ? feed.viewer.role : lastRole();
    if (feed.kind === 'ok') rememberRole(role);
    const welcomeName = takeWelcomeParam();
    const welcome = shouldWelcome({ param: welcomeName !== null, role });
    // 'offline': the owner's unlocked browser (or vite dev, which has no api/) can't reach the feed,
    // so the stories this device saved last time (else the bundled ones) render with a quiet chip.
    const stories = feed.kind === 'ok' ? feed.stories : feed.kind === 'failed' && feed.cached?.length ? feed.cached : newestFirst(STORIES);
    root.render(
      <StrictMode>
        <StoreProvider stories={stories}>
          <App stories={stories} offline={gate === 'offline'} stale={feed.kind === 'ok' ? feed.stale : undefined} role={role} welcome={welcome} viewerName={welcomeName || (feed.kind === 'ok' ? feed.viewer.name : undefined)} />
        </StoreProvider>
      </StrictMode>,
    );
  });
}
