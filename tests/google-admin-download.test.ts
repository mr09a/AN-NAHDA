import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_GITHUB_REPO,
  getGithubLatestApkUrl,
  OFFICIAL_APK_DOWNLOAD_URL,
} from '../src/lib/appVersion';
import {
  formatNativeGoogleError,
  normalizeNativeGoogleError,
} from '../src/lib/nativeGoogleAuth';

describe('official APK download link', () => {
  test('is the direct GitHub latest-release download of the real asset', () => {
    expect(OFFICIAL_APK_DOWNLOAD_URL).toBe(
      'https://github.com/mr09a/AN-NAHDA/releases/latest/download/An-Nahda-Madrasa.apk'
    );
    expect(getGithubLatestApkUrl(DEFAULT_GITHUB_REPO)).toBe(
      OFFICIAL_APK_DOWNLOAD_URL
    );
  });
});

describe('native Google sign-in errors', () => {
  test('DEVELOPER_ERROR (status 10) means Console setup is still pending', () => {
    const err = normalizeNativeGoogleError({
      code: 'google/setup-pending',
      message: 'DEVELOPER_ERROR',
    });
    expect(err.code).toBe('google/setup-pending');
    const msg = formatNativeGoogleError(err, 'bn') || '';
    expect(msg).toContain('সেটআপ এখনো শেষ হয়নি');
    // Never the old "Google login does not work in the app" dead-end.
    expect(msg).not.toContain('কাজ করে না');
  });

  test('cancellation and network errors get their own messages', () => {
    expect(
      normalizeNativeGoogleError(new Error('SIGN_IN_CANCELLED 12501')).code
    ).toBe('google/cancelled');
    expect(normalizeNativeGoogleError(new Error('status 7: network')).code).toBe(
      'google/network'
    );
    expect(
      formatNativeGoogleError({ code: 'google/cancelled' }, 'bn')
    ).toContain('বাতিল');
  });

  test('non-Google errors are left to the Firebase error formatter', () => {
    expect(
      formatNativeGoogleError({ code: 'auth/invalid-credential' }, 'bn')
    ).toBeNull();
  });
});
