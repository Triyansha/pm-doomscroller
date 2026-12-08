import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import App from './App';
import { fetchFeed } from './api';
import { gateDecision, hasUnlockMarker } from './gate';
import { STORIES } from './data/stories';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

// Private app: the owner opens /?key=<OWNER_KEY> once per browser; /api/unlock sets the cookie.
const key = new URLSearchParams(location.search).get('key');
if (key) {
  location.replace(`/api/unlock?key=${encodeURIComponent(key)}`);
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
          <App stories={stories} offline={gate === 'offline'} />
        </StoreProvider>
      </StrictMode>,
    );
  });
}
