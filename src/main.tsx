import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { VerifyDocumentView } from './components/VerifyDocumentView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  isRunningInsideBundledApk,
} from './lib/appVersion.ts';
import './index.css';

// Recover smoothly once if a newly deployed bundle invalidates a lazy chunk mid-session
if (typeof window !== 'undefined') {
  const recoverStaleChunkReload = () => {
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
  };
  window.addEventListener('vite:preloadError', recoverStaleChunkReload);
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      typeof reason === 'string'
        ? reason
        : reason instanceof Error
          ? reason.message
          : '';
    if (
      /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk \d+ failed/i.test(
        message
      )
    ) {
      recoverStaleChunkReload();
    }
  });
}

const isPreviewHost =
  typeof window !== 'undefined' &&
  /^ais-(dev|pre)-/.test(window.location.hostname);

if (isRunningInsideBundledApk() || isPreviewHost) {
  // Inside bundled Capacitor APK or ephemeral preview hosts, unregister any
  // Service Worker so mobile browsers never get stuck on a stale cached shell.
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
  }
  if (isPreviewHost && typeof window !== 'undefined' && 'caches' in window) {
    void caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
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

const isVerifyPage = window.location.hash.startsWith('#/verify');
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isVerifyPage ? <VerifyDocumentView /> : <App />}
  </ErrorBoundary>
);
