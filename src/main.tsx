import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  applyCleanWebUpdateAndReload,
  BUILD_EPOCH,
  BUILD_NUMBER,
  getAssetUrl,
  isRunningInsideBundledApk,
} from './lib/appVersion.ts';
import './index.css';

if (isRunningInsideBundledApk()) {
  // Inside bundled Capacitor APK (localhost), unregister any Service Worker so local dist/ stays clean
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
  }
} else {
  let reloading = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  }

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        setInterval(() => {
          void registration.update();
        }, 5 * 60 * 1000);
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              void registration.update();
            }
          });
        }
      }
    },
  });

  // Live startup version probe against deployed version.json to prevent stale SW shell caches
  if (typeof window !== 'undefined') {
    void (async () => {
      try {
        const res = await fetch(`${getAssetUrl('version.json')}?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const remote = (await res.json()) as {
          buildNumber?: number;
          buildEpoch?: number;
        };
        const remoteBuild = Number(remote.buildNumber || 0);
        const remoteEpoch = Number(remote.buildEpoch || 0);
        const newerBuild = remoteBuild > 0 && BUILD_NUMBER > 0 && remoteBuild > BUILD_NUMBER;
        const newerEpoch =
          remoteEpoch > 0 && BUILD_EPOCH > 0 && remoteEpoch > BUILD_EPOCH + 30_000;
        if (newerBuild || newerEpoch) {
          const guardKey = `annahda_sw_refreshed_${remoteBuild}_${remoteEpoch}`;
          if (!sessionStorage.getItem(guardKey)) {
            sessionStorage.setItem(guardKey, '1');
            await applyCleanWebUpdateAndReload();
          }
        }
      } catch {
        // ignore offline or dev preview version.json absence
      }
    })();
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
