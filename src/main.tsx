import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initStorage } from './game/storage';
import './index.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Offline shell is best-effort; the game runs without it.
    });
  });
}

// Load persisted stats/achievements/settings into the storage cache before
// first render so the app reads them synchronously. Never block the game
// on storage: fall through after a short grace period.
const storageReady = Promise.race([
  initStorage(),
  new Promise((resolve) => setTimeout(resolve, 3000)),
]);

void storageReady.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
