import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  isRunningInsideBundledApk,
} from './lib/appVersion.ts';
import './index.css';

// Recover smoothly once if a newly deployed bundle invalidates a lazy chunk mid-session
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    try {
      const key = 'annahda_preload_reload_ts';
      const prev = Number(sessionStorage.getItem(key) || '0');
      const now = Date.now();
      if (now - prev > 30_000) {
        sessionStorage.setItem(key, String(now));
        window.location.reload();
      }
    } catch {
      // ignore storage restrictions
    }
  });
}

if (isRunningInsideBundledApk()) {
  // Inside bundled Capacitor APK (localhost), unregister any Service Worker so local dist/ stays clean
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
  }
} else {
  // Register service worker quietly without forcing automatic reloads
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        setInterval(() => {
          void registration.update().catch(() => undefined);
        }, 15 * 60 * 1000);
      }
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
