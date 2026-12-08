import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import App from './App';
import { fetchFeed } from './api';
import { gateDecision, hasUnlockMarker } from './gate';
import { auditRequest, fetchAuditStory, withoutAuditToken } from './audit';
import { STORIES } from './data/stories';
import './styles.css';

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
      root.render(
        <main className="private-card">
          <p>This is a private app.</p>
        </main>,
      );
      return;
    }
    // 'offline': the owner's unlocked browser (or vite dev, which has no api/) can't reach the feed,
    // so the bundled stories render with a quiet chip.
    const stories = feed.kind === 'ok' ? feed.stories : STORIES;
    root.render(
      <StrictMode>
        <StoreProvider stories={stories}>
          <App stories={stories} offline={gate === 'offline'} stale={feed.kind === 'ok' ? feed.stale : undefined} />
        </StoreProvider>
      </StrictMode>,
    );
  });
}
