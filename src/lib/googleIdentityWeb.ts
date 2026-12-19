import firebaseConfig from '../../firebase-applet-config.json';
import { NativeGoogleAuthError } from './nativeGoogleAuth';

/**
 * Web Google sign-in fallback using Google Identity Services (GIS).
 *
 * Why: on mobile Chrome the Firebase popup is often blocked, and the old
 * fallback (signInWithRedirect through the firebaseapp.com auth handler)
 * can land on accounts.google.com with a malformed request — Google shows
 * "400. That's an error. The server cannot process the request because it
 * is malformed." (seen on another phone, 2026-12-19). GIS runs entirely on
 * this page: Google returns an access token, which Firebase accepts via
 * signInWithCredential. No redirect, no auth handler, no malformed URL.
 *
 * One-time setup in Google Cloud Console (free): APIs & Services ->
 * Credentials -> the Web OAuth client (same ID as oAuthClientId in
 * firebase-applet-config.json) -> Authorized JavaScript origins must
 * include https://mr09a.github.io . Until then GIS reports an origin
 * error and the UI shows a truthful setup-pending message.
 */

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

interface GisIdGlobal {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  prompt: (
    momentListener?: (notification: {
      isNotDisplayed: () => boolean;
      isSkippedMoment: () => boolean;
      isDismissedMoment: () => boolean;
    }) => void
  ) => void;
  cancel: () => void;
}

interface GisGlobal {
  accounts?: {
    id?: GisIdGlobal;
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (error: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
    };
  };
}

let gisScriptPromise: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('GIS is only available in a browser.'));
  }
  const existing = (window as unknown as { google?: GisGlobal }).google;
  if (existing?.accounts?.oauth2) return Promise.resolve();
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisScriptPromise = null;
        reject(
          new NativeGoogleAuthError(
            'google/network',
            'Google Identity Services script failed to load.'
          )
        );
      };
      document.head.appendChild(script);
    });
  }
  return gisScriptPromise;
}

/** Opens the GIS account chooser and resolves with a Google access token. */
export async function googleIdentityAccessToken(): Promise<string> {
  await loadGisScript();
  const gis = (window as unknown as { google?: GisGlobal }).google;
  const oauth2 = gis?.accounts?.oauth2;
  const clientId = String(
    (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || ''
  ).trim();
  if (!oauth2 || !clientId) {
    throw new NativeGoogleAuthError(
      'google/setup-pending',
      'Google Identity Services is not configured for this app yet.'
    );
  }
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (response) => {
        if (response.access_token) {
          resolve(response.access_token);
          return;
        }
        const detail = `${response.error || ''} ${response.error_description || ''}`;
        if (/origin|client|redirect/i.test(detail)) {
          reject(
            new NativeGoogleAuthError(
              'google/setup-pending',
              `Google sign-in origin is not authorized yet. ${detail}`.trim()
            )
          );
        } else if (/access_denied|cancel/i.test(detail)) {
          reject(
            new NativeGoogleAuthError('google/cancelled', 'Google sign-in was cancelled.')
          );
        } else {
          reject(
            new NativeGoogleAuthError(
              'google/failed',
              `Google sign-in failed. ${detail}`.trim()
            )
          );
        }
      },
      error_callback: (error) => {
        const detail = `${error?.type || ''} ${error?.message || ''}`;
        if (/popup_closed|cancel/i.test(detail)) {
          reject(
            new NativeGoogleAuthError('google/cancelled', 'Google sign-in was cancelled.')
          );
        } else if (/origin|client/i.test(detail)) {
          reject(
            new NativeGoogleAuthError(
              'google/setup-pending',
              `Google sign-in origin is not authorized yet. ${detail}`.trim()
            )
          );
        } else {
          reject(
            new NativeGoogleAuthError(
              'google/failed',
              `Google sign-in failed. ${detail}`.trim()
            )
          );
        }
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}

/**
 * Opens the GIS account chooser and resolves with a Google ID token.
 * Preferred over the access-token flow: the ID token carries Google's
 * email_verified claim, so Firebase marks the account verified and the
 * verified-email member claim (Google UID != password-account UID) can
 * run. An access-token-only credential can leave emailVerified=false,
 * which blocked that claim and showed a meaningless "Resend
 * verification" for a Google account. Rejects with
 * 'google/id-token-unavailable' when One Tap cannot display, so the
 * caller can fall back to the access-token flow.
 */
export async function googleIdentityIdToken(): Promise<string> {
  await loadGisScript();
  const gis = (window as unknown as { google?: GisGlobal }).google;
  const id = gis?.accounts?.id;
  const clientId = String(
    (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || ''
  ).trim();
  if (!id || !clientId) {
    throw new NativeGoogleAuthError(
      'google/id-token-unavailable',
      'Google Identity Services ID token is not configured for this app yet.'
    );
  }
  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try { id.cancel(); } catch { /* ignore */ }
      reject(new NativeGoogleAuthError(
        'google/id-token-unavailable',
        'Google account chooser did not complete.'
      ));
    }, 90000);
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      fn();
    };
    id.initialize({
      client_id: clientId,
      auto_select: false,
      cancel_on_tap_outside: true,
      callback: (response) => {
        if (response.credential) {
          done(() => resolve(response.credential as string));
        } else {
          done(() => reject(new NativeGoogleAuthError(
            'google/id-token-unavailable',
            'Google did not return an ID token.'
          )));
        }
      },
    });
    id.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        done(() => reject(new NativeGoogleAuthError(
          'google/id-token-unavailable',
          'Google account chooser could not be displayed.'
        )));
      }
    });
  });
}
