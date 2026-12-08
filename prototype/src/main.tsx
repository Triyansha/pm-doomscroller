import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import App from './App';
import { fetchFeed } from './api';
import { STORIES } from './data/stories';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

// Private app: the owner opens /?key=<OWNER_KEY> once per browser; /api/unlock sets the cookie.
const key = new URLSearchParams(location.search).get('key');
if (key) {
  location.replace(`/api/unlock?key=${encodeURIComponent(key)}`);
} else {
  fetchFeed().then((feed) => {
    if (feed.kind === 'locked') {
      root.render(
        <main className="private-card">
          <p>This is a private app.</p>
        </main>,
      );
      return;
    }
    // Offline (or vite dev, which has no api/): the bundled stories render with a quiet chip.
    const stories = feed.kind === 'ok' ? feed.stories : STORIES;
    root.render(
      <StrictMode>
        <StoreProvider>
          <App stories={stories} offline={feed.kind === 'offline'} />
        </StoreProvider>
      </StrictMode>,
    );
  });
}
