import { describe, expect, test } from 'bun:test';
import {
  compareVersions,
  evaluateGithubReleaseNewer,
  parseReleaseVersionCode,
  parseVersionBuildNumber,
} from '../src/lib/appVersion';
// @ts-expect-error plain .mjs helper shared with CI
import {
  assertFingerprintMatch,
  assertPackageId,
  checkCapacitorConfig,
  computeAndroidVersion,
  normalizeFingerprint,
  PACKAGE_ID,
  patchBuildGradle,
  verifyBadging,
} from '../scripts/android-release.mjs';

describe('deterministic monotonic Android version', () => {
  test('commit count drives versionName/versionCode/tag', () => {
    expect(computeAndroidVersion(27)).toEqual({
      buildNumber: 27,
      versionCode: 200000027,
      versionName: '2.0.27',
      tag: 'v2.0.27',
    });
  });

  test('same commit => same version; later merge => strictly higher', () => {
    expect(computeAndroidVersion(25)).toEqual(computeAndroidVersion(25));
    expect(computeAndroidVersion(26).versionCode).toBeGreaterThan(
      computeAndroidVersion(25).versionCode
    );
  });

  test('above legacy time-based codes and the v1.0.12 release', () => {
    // Legacy scheme was epoch-seconds/10 (~179.7M in Dec 2026).
    expect(computeAndroidVersion(13).versionCode).toBeGreaterThan(179_999_999);
    expect(compareVersions(computeAndroidVersion(25).versionName, '1.0.12')).toBe(1);
    expect(compareVersions(computeAndroidVersion(25).versionName, '1.0.99')).toBe(1);
  });

  test('rejects invalid counts', () => {
    expect(() => computeAndroidVersion(0)).toThrow();
    expect(() => computeAndroidVersion('x')).toThrow();
    expect(() => computeAndroidVersion(2.5)).toThrow();
  });
});

describe('permanent package ID guard', () => {
  test('accepts only the permanent ID', () => {
    expect(PACKAGE_ID).toBe('com.annahda.madrasa.portal');
    expect(assertPackageId('com.annahda.madrasa.portal')).toBe(PACKAGE_ID);
    expect(() => assertPackageId('com.example.other')).toThrow(/PACKAGE ID GUARD/);
    expect(() => assertPackageId(undefined)).toThrow();
  });

  test('capacitor config check', () => {
    expect(checkCapacitorConfig({ appId: PACKAGE_ID, webDir: 'dist' })).toBeTruthy();
    expect(() => checkCapacitorConfig({ appId: 'com.other.app', webDir: 'dist' })).toThrow();
  });
});

const CAPACITOR_GRADLE = `apply plugin: 'com.android.application'

android {
    namespace "com.annahda.madrasa.portal"
    compileSdk 34
    defaultConfig {
        applicationId "com.annahda.madrasa.portal"
        minSdkVersion 22
        targetSdkVersion 34
        versionCode 1
        versionName "1.0"
        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }
}
`;

describe('patchBuildGradle', () => {
  test('sets version and env-based release signing, no secrets/debug key', () => {
    const out = patchBuildGradle(CAPACITOR_GRADLE, {
      versionCode: 200000027,
      versionName: '1.0.27',
    });
    expect(out).toContain('versionCode 200000027');
    expect(out).toContain('versionName "1.0.27"');
    expect(out).toContain('signingConfig signingConfigs.release');
    expect(out).toContain('System.getenv("ANDROID_RELEASE_KEYSTORE_PATH")');
    expect(out).toContain('System.getenv("ANDROID_RELEASE_KEYSTORE_PASSWORD")');
    expect(out).not.toContain('debug.keystore');
    expect(out).not.toMatch(/storePassword\s+'/);
  });

  test('refuses a different applicationId', () => {
    const bad = CAPACITOR_GRADLE.replaceAll(PACKAGE_ID, 'com.example.changed');
    expect(() =>
      patchBuildGradle(bad, { versionCode: 200000027, versionName: '1.0.27' })
    ).toThrow(/PACKAGE ID GUARD/);
  });

  test('idempotent for signing config', () => {
    const once = patchBuildGradle(CAPACITOR_GRADLE, {
      versionCode: 200000027,
      versionName: '1.0.27',
    });
    const twice = patchBuildGradle(once, { versionCode: 200000028, versionName: '1.0.28' });
    expect(twice.match(/signingConfigs \{/g)).toHaveLength(1);
    expect(twice).toContain('versionCode 200000028');
  });
});

describe('signing fingerprint guard', () => {
  const fp = 'AB'.repeat(32);
  test('normalizes colons/case', () => {
    expect(normalizeFingerprint('ab:cd')).toBe('ABCD');
    expect(assertFingerprintMatch(fp.toLowerCase(), fp.match(/.{2}/g)!.join(':'))).toBe(fp);
  });
  test('fails closed on missing or mismatched fingerprint', () => {
    expect(() => assertFingerprintMatch(fp, '')).toThrow(/not set/);
    expect(() => assertFingerprintMatch(fp, 'CD'.repeat(32))).toThrow(/MISMATCH/);
    expect(() => assertFingerprintMatch('', fp)).toThrow();
    expect(() => assertFingerprintMatch(fp, 'ABCD')).toThrow(/64 hex/);
  });
});

describe('APK badging verification', () => {
  const badging =
    "package: name='com.annahda.madrasa.portal' versionCode='200000027' versionName='1.0.27' platformBuildVersionName='14'\nsdkVersion:'22'";
  test('accepts exact identity', () => {
    expect(verifyBadging(badging, { versionCode: 200000027, versionName: '1.0.27' })).toEqual({
      packageId: PACKAGE_ID,
      versionCode: 200000027,
      versionName: '1.0.27',
    });
  });
  test('rejects wrong package/version/testOnly', () => {
    expect(() =>
      verifyBadging(badging.replace(PACKAGE_ID, 'com.other'), {
        versionCode: 200000027,
        versionName: '1.0.27',
      })
    ).toThrow();
    expect(() =>
      verifyBadging(badging, { versionCode: 200000028, versionName: '1.0.28' })
    ).toThrow(/versionCode mismatch/);
    expect(() =>
      verifyBadging(`${badging}\ntestOnly`, { versionCode: 200000027, versionName: '1.0.27' })
    ).toThrow(/testOnly/);
  });
});

describe('in-app update comparison', () => {
  test('compareVersions is numeric, not lexicographic', () => {
    expect(compareVersions('1.0.9', '1.0.12')).toBe(-1);
    expect(compareVersions('v1.0.27', '1.0.27')).toBe(0);
    expect(compareVersions('1.1.0', '1.0.99')).toBe(1);
  });

  test('parses build number and release versionCode', () => {
    expect(parseVersionBuildNumber('v1.0.27')).toBe(27);
    expect(parseReleaseVersionCode('- Version Code: `200000027`')).toBe(200000027);
    expect(parseReleaseVersionCode('no code here')).toBe(0);
  });

  const local = {
    localVersion: '1.0.27',
    localBuildNumber: 27,
    localBuildEpoch: 1_000_000,
    localVersionCode: 200000027,
  };

  test('newer versionCode prompts; equal/older never prompts', () => {
    expect(
      evaluateGithubReleaseNewer(
        { version: '1.0.28', remoteBuild: 28, publishedEpoch: 2_000_000, remoteVersionCode: 200000028 },
        local
      )
    ).toBe(true);
    expect(
      evaluateGithubReleaseNewer(
        { version: '1.0.27', remoteBuild: 27, publishedEpoch: 9_999_999, remoteVersionCode: 200000027 },
        local
      )
    ).toBe(false);
    // Re-published older release (newer publish date) must not prompt.
    expect(
      evaluateGithubReleaseNewer(
        { version: '1.0.12', remoteBuild: 12, publishedEpoch: 9_999_999, remoteVersionCode: 179700000 },
        local
      )
    ).toBe(false);
  });

  test('versionCode wins over a misleading version string', () => {
    expect(
      evaluateGithubReleaseNewer(
        { version: '9.9.9', remoteBuild: 99, publishedEpoch: 9_999_999, remoteVersionCode: 200000010 },
        local
      )
    ).toBe(false);
  });

  test('falls back to numeric version compare for legacy releases', () => {
    const legacyLocal = { ...local, localVersion: '1.0.12', localBuildNumber: 12, localVersionCode: 0 };
    expect(
      evaluateGithubReleaseNewer(
        { version: '1.0.25', remoteBuild: 25, publishedEpoch: 0, remoteVersionCode: 200000025 },
        legacyLocal
      )
    ).toBe(true);
    expect(
      evaluateGithubReleaseNewer(
        { version: '1.0.9', remoteBuild: 9, publishedEpoch: 9_999_999 },
        legacyLocal
      )
    ).toBe(false);
    expect(
      evaluateGithubReleaseNewer({ version: '1.0.12', remoteBuild: 12, publishedEpoch: 9_999_999 }, legacyLocal)
    ).toBe(false);
  });
});
