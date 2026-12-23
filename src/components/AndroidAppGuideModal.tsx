import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  Globe,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { generateAndroidApkProjectZip } from '../lib/androidApkProjectZip';
import {
  OFFICIAL_APK_DOWNLOAD_URL,
  isNativeAndroidApp,
  openExternalLink,
  triggerOfficialApkDownload,
} from '../lib/appVersion';
import { buildAppShareMessage, getOfficialReleasePageUrl } from '../lib/v2/appShareGuide';
import { useBackLayer } from '../lib/backNavigation';
import { isSafeHttpsUrl } from '../lib/security';
import { usePWAInstall } from '../lib/usePWAInstall';
import type { LangMode } from '../types/madrasa';

interface AndroidAppGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: LangMode;
  onNotify?: (msg: string) => void;
}

const OFFICIAL_GITHUB_PAGES_URL = 'https://mr09a.github.io/AN-NAHDA/';
const GITHUB_PAGES_MANIFEST_URL = 'https://mr09a.github.io/AN-NAHDA/manifest.webmanifest';

const FIXED_GITHUB_WORKFLOW_YAML = `name: Build An-Nahda Android APK

# Every merge to main builds + publishes a signed release APK.
# Signing identity is permanent: package com.annahda.madrasa.portal and ONE
# release keystore held only in GitHub Actions Secrets (never in git, never
# in the Actions cache, never a debug key). If any secret/variable below is
# missing or the fingerprint does not match, this workflow FAILS and nothing
# is published. Setup: docs/ANDROID_APK_RELEASE.md
#
# Required secrets (template):
#   Note: The official mr09a/AN-NAHDA workflow decrypts committed
#   android/release-keystore.enc using ANDROID_RELEASE_KEYSTORE_PASSWORD
#   and ANDROID_RELEASE_KEY_ALIAS. If exporting a fresh standalone repo:
#   ANDROID_RELEASE_KEYSTORE_BASE64    base64 of the release .keystore file
#                                      (legacy name ANDROID_KEYSTORE_BASE64
#                                      is also accepted for the keystore)
#   ANDROID_RELEASE_KEYSTORE_PASSWORD  keystore password
#   ANDROID_RELEASE_KEY_ALIAS          key alias inside the keystore
#   ANDROID_RELEASE_KEY_PASSWORD       key password
# Required variable (public fingerprint, not a secret):
#   ANDROID_RELEASE_CERT_SHA256        SHA-256 of the signing certificate

on:
  workflow_dispatch:
  push:
    branches: [main]

permissions:
  contents: write

concurrency:
  group: build-apk-main
  cancel-in-progress: false

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository (full history for deterministic version)
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Compute deterministic monotonic version
        run: |
          set -euo pipefail
          COMMIT_COUNT="$(git rev-list --count HEAD)"
          node scripts/android-release.mjs version "$COMMIT_COUNT" >> "$GITHUB_ENV"
          echo "APK_COMMIT_EPOCH_MS=$(( $(git show -s --format=%ct HEAD) * 1000 ))" >> "$GITHUB_ENV"
          node scripts/android-release.mjs version "$COMMIT_COUNT"

      - name: Verify permanent package ID in Capacitor config
        run: node scripts/android-release.mjs check-config capacitor.config.json

      - name: Setup Java 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Restore release keystore from Secrets (fail closed)
        env:
          KEYSTORE_BASE64: \${{ secrets.ANDROID_RELEASE_KEYSTORE_BASE64 || secrets.ANDROID_KEYSTORE_BASE64 }}
          ANDROID_RELEASE_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEYSTORE_PASSWORD }}
          ANDROID_RELEASE_KEY_ALIAS: \${{ secrets.ANDROID_RELEASE_KEY_ALIAS }}
          ANDROID_RELEASE_KEY_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEY_PASSWORD }}
          EXPECTED_CERT_SHA256: \${{ vars.ANDROID_RELEASE_CERT_SHA256 }}
        run: |
          set -euo pipefail
          missing=""
          [ -n "$KEYSTORE_BASE64" ] || missing="$missing ANDROID_RELEASE_KEYSTORE_BASE64"
          [ -n "$ANDROID_RELEASE_KEYSTORE_PASSWORD" ] || missing="$missing ANDROID_RELEASE_KEYSTORE_PASSWORD"
          [ -n "$ANDROID_RELEASE_KEY_ALIAS" ] || missing="$missing ANDROID_RELEASE_KEY_ALIAS"
          [ -n "$ANDROID_RELEASE_KEY_PASSWORD" ] || missing="$missing ANDROID_RELEASE_KEY_PASSWORD"
          [ -n "$EXPECTED_CERT_SHA256" ] || missing="$missing ANDROID_RELEASE_CERT_SHA256(variable)"
          if [ -n "$missing" ]; then
            echo "::error::Missing required Android signing configuration:$missing"
            echo "Refusing to build with a debug/cache key. Follow docs/ANDROID_APK_RELEASE.md to create the permanent release keystore and set the secrets/variable, then re-run."
            exit 1
          fi

          KEYSTORE_PATH="$RUNNER_TEMP/annahda-release.keystore"
          printf '%s' "$KEYSTORE_BASE64" | base64 -d > "$KEYSTORE_PATH"
          chmod 600 "$KEYSTORE_PATH"
          echo "ANDROID_RELEASE_KEYSTORE_PATH=$KEYSTORE_PATH" >> "$GITHUB_ENV"

          # Prove alias + passwords actually open the keystore, and that its
          # certificate is the expected permanent one. Only the public
          # fingerprint is printed; secret values never are.
          CERT_LINE="$(keytool -list -v -keystore "$KEYSTORE_PATH" \\
            -storepass "$ANDROID_RELEASE_KEYSTORE_PASSWORD" \\
            -alias "$ANDROID_RELEASE_KEY_ALIAS" | grep -m1 'SHA256:')"
          ACTUAL_CERT_SHA256="$(printf '%s' "$CERT_LINE" | sed 's/.*SHA256:[[:space:]]*//')"
          node scripts/android-release.mjs check-fingerprint "$ACTUAL_CERT_SHA256" "$EXPECTED_CERT_SHA256"
          echo "APK_CERT_SHA256=$(printf '%s' "$ACTUAL_CERT_SHA256" | tr -d ':[:space:]' | tr '[:lower:]' '[:upper:]')" >> "$GITHUB_ENV"

      - name: Install project dependencies
        run: npm install --legacy-peer-deps

      - name: Setup Bun (unit tests)
        uses: oven-sh/setup-bun@v2

      - name: Run unit tests and type check
        run: |
          set -euo pipefail
          npm run test:unit
          npm run lint

      - name: Build web app with version metadata
        run: |
          set -euo pipefail
          export VITE_APP_VERSION="$APK_VERSION_NAME"
          export VITE_BUILD_NUMBER="$APK_BUILD_NUMBER"
          export VITE_VERSION_CODE="$APK_VERSION_CODE"
          export VITE_BUILD_EPOCH="$APK_COMMIT_EPOCH_MS"
          export VITE_GITHUB_REPO="\${{ github.repository }}"
          export VITE_BUILD_DATE="$(git show -s --format=%cs HEAD)"
          export VITE_GIT_SHA="\${{ github.sha }}"
          export VITE_APP_ID="com.annahda.madrasa.portal"
          export VITE_APK_CERT_SHA256="$APK_CERT_SHA256"
          npm run build

      - name: Setup Capacitor 6 for Android
        run: |
          set -euo pipefail
          npm install --no-save --legacy-peer-deps @capacitor/core@6 @capacitor/cli@6 @capacitor/android@6 @capacitor/app@6
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          npx cap sync android
          node scripts/android-release.mjs patch-gradle android/app/build.gradle "$APK_VERSION_CODE" "$APK_VERSION_NAME"
          grep -q 'applicationId "com.annahda.madrasa.portal"' android/app/build.gradle
          ! grep -q 'debug.keystore' android/app/build.gradle

      - name: Apply Madrasa App Icon
        run: |
          set -euo pipefail
          rm -f android/app/src/main/res/mipmap-anydpi-v26/ic_launcher*.xml
          for dir in mipmap-mdpi mipmap-hdpi mipmap-xhdpi mipmap-xxhdpi mipmap-xxxhdpi; do
            mkdir -p "android/app/src/main/res/\${dir}"
            cp public/pwa-512x512.png "android/app/src/main/res/\${dir}/ic_launcher.png"
            cp public/pwa-512x512.png "android/app/src/main/res/\${dir}/ic_launcher_round.png"
          done

      - name: Setup Android SDK 34
        run: |
          set -euo pipefail
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "ANDROID_HOME=$SDK_DIR" >> "$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=$SDK_DIR" >> "$GITHUB_ENV"
          echo "sdk.dir=$SDK_DIR" > android/local.properties
          SDKMGR="$(find "$SDK_DIR/cmdline-tools" -name sdkmanager -type f | head -n 1)"
          (yes || true) | "$SDKMGR" --licenses >/dev/null 2>&1 || true
          "$SDKMGR" "platform-tools" "platforms;android-34" "build-tools;34.0.0"

      - name: Build signed release APK
        working-directory: android
        env:
          ANDROID_RELEASE_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEYSTORE_PASSWORD }}
          ANDROID_RELEASE_KEY_ALIAS: \${{ secrets.ANDROID_RELEASE_KEY_ALIAS }}
          ANDROID_RELEASE_KEY_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEY_PASSWORD }}
        run: |
          set -euo pipefail
          chmod +x gradlew
          ./gradlew assembleRelease --no-daemon

      - name: Verify APK package, version and signing fingerprint
        env:
          EXPECTED_CERT_SHA256: \${{ vars.ANDROID_RELEASE_CERT_SHA256 }}
        run: |
          set -euo pipefail
          cp android/app/build/outputs/apk/release/app-release.apk An-Nahda-Madrasa.apk
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          AAPT2="$SDK_DIR/build-tools/34.0.0/aapt2"
          APKSIGNER="$SDK_DIR/build-tools/34.0.0/apksigner"

          "$AAPT2" dump badging An-Nahda-Madrasa.apk > badging.txt
          head -n 1 badging.txt
          node scripts/android-release.mjs verify-badging "$APK_VERSION_CODE" "$APK_VERSION_NAME" < badging.txt

          CERT_INFO="$("$APKSIGNER" verify --verbose --print-certs An-Nahda-Madrasa.apk)"
          echo "$CERT_INFO"
          ACTUAL_SHA256="$(printf '%s\\n' "$CERT_INFO" | sed -n 's/.*SHA-256 digest:[[:space:]]*//p' | sed -n '1p')"
          node scripts/android-release.mjs check-fingerprint "$ACTUAL_SHA256" "$EXPECTED_CERT_SHA256"

          {
            echo "### Android APK verified"
            echo "- Package ID: \`com.annahda.madrasa.portal\`"
            echo "- Version: \`$APK_VERSION_NAME\` (versionCode \`$APK_VERSION_CODE\`)"
            echo "- Signing SHA-256: \`$APK_CERT_SHA256\`"
          } >> "$GITHUB_STEP_SUMMARY"

      - name: Upload Downloadable APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: An-Nahda-Madrasa-APK
          path: An-Nahda-Madrasa.apk
          if-no-files-found: error

      - name: Publish APK Release (in-app update source)
        if: github.ref == 'refs/heads/main'
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ env.APK_RELEASE_TAG }}
          name: An-Nahda Madrasa v\${{ env.APK_VERSION_NAME }}
          body: |
            আন-নাহদা গ্লোবাল মডেল মাদ্রাসা — সর্বশেষ অ্যান্ড্রয়েড অ্যাপ (v\${{ env.APK_VERSION_NAME }})।
            অ্যাপের ভেতরে আপডেটের নোটিশ এলে বাটনে চাপ দিয়ে এই APK ডাউনলোড করে ইনস্টল করুন; আগের অ্যাপ মুছতে হবে না।
            - Package ID: \`com.annahda.madrasa.portal\`
            - Version: \`\${{ env.APK_VERSION_NAME }}\`
            - Version Code: \`\${{ env.APK_VERSION_CODE }}\`
            - Signing SHA-256: \`\${{ env.APK_CERT_SHA256 }}\`
            - Commit: \`\${{ github.sha }}\`
            সরাসরি ডাউনলোড: https://github.com/\${{ github.repository }}/releases/latest/download/An-Nahda-Madrasa.apk
          files: An-Nahda-Madrasa.apk
          fail_on_unmatched_files: true
          make_latest: true

      - name: Remove keystore from runner
        if: always()
        run: rm -f "$RUNNER_TEMP/annahda-release.keystore"`;

function isPrivatePreviewUrl(url: string): boolean {
  return /ais-(dev|pre)-/i.test(url);
}

export function AndroidAppGuideModal({
  isOpen,
  onClose,
  lang,
  onNotify,
}: AndroidAppGuideModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : OFFICIAL_GITHUB_PAGES_URL;
  const isPrivatePreview = isPrivatePreviewUrl(currentOrigin);
  const defaultPublicUrl = isPrivatePreview ? OFFICIAL_GITHUB_PAGES_URL : `${currentOrigin}${(import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')}`;

  const [copiedKey, setCopiedKey] = useState<'url' | 'public' | 'yml' | 'share_guide' | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [apkProjectUrl, setApkProjectUrl] = useState(defaultPublicUrl);
  const [publicDeployUrl, setPublicDeployUrl] = useState(defaultPublicUrl);
  const [checkingLive, setCheckingLive] = useState(false);
  const [liveStatus, setLiveStatus] = useState<'idle' | 'ready' | 'not_ready'>('idle');
  const [pwabuilderWarning, setPwabuilderWarning] = useState<string | null>(null);
  const [apkDownloadNotice, setApkDownloadNotice] = useState<string | null>(null);

  useBackLayer(isOpen, 'android-apk-guide-modal', onClose);

  if (!isOpen) return null;

  const copyText = async (text: string, key: 'url' | 'public' | 'yml' | 'share_guide') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  };

  const handleCheckPublicManifest = async () => {
    const trimmed = publicDeployUrl.trim().replace(/\/$/, '');
    if (!trimmed.startsWith('https://') || isPrivatePreviewUrl(trimmed)) {
      setLiveStatus('not_ready');
      setPwabuilderWarning(
        lang === 'bn'
          ? 'পাবলিক https:// লিংক দিন (যেমন https://mr09a.github.io/AN-NAHDA/)।'
          : 'Enter a public https:// URL (e.g. https://mr09a.github.io/AN-NAHDA/).'
      );
      return;
    }
    setCheckingLive(true);
    setPwabuilderWarning(null);
    try {
      const manifestUrl = trimmed.endsWith('/AN-NAHDA')
        ? GITHUB_PAGES_MANIFEST_URL
        : `${trimmed}/manifest.webmanifest`;
      const res = await fetch(manifestUrl, { mode: 'cors' });
      if (res.ok) {
        setLiveStatus('ready');
      } else {
        setLiveStatus('not_ready');
      }
    } catch {
      setLiveStatus('not_ready');
    } finally {
      setCheckingLive(false);
    }
  };

  const handleDownloadApkProject = async () => {
    const target = (apkProjectUrl || OFFICIAL_GITHUB_PAGES_URL).trim();
    if (!isSafeHttpsUrl(target)) {
      setPwabuilderWarning(
        lang === 'bn'
          ? 'অবৈধ লিংক: অনুগ্রহ করে একটি নিরাপদ https:// লিংক দিন।'
          : 'Invalid URL: please enter a valid https:// URL.'
      );
      return;
    }
    setPwabuilderWarning(null);
    if (isNativeAndroidApp()) {
      setPwabuilderWarning(
        lang === 'bn'
          ? 'প্রজেক্ট .zip ফাইলটি Android অ্যাপের ভেতরের বদলে Chrome/কম্পিউটার ব্রাউজারে https://mr09a.github.io/AN-NAHDA/ খুলে ডাউনলোড করুন।'
          : 'Please open https://mr09a.github.io/AN-NAHDA/ in Chrome or a desktop browser to download the .zip builder project.'
      );
      return;
    }
    setDownloadingZip(true);
    try {
      const zipBlob = await generateAndroidApkProjectZip(target);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'annahda-android-apk-project.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotify?.(lang === 'bn' ? 'ডাউনলোড শুরু হচ্ছে…' : 'Starting download…');
    } catch (err) {
      setPwabuilderWarning(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'APK প্রজেক্ট তৈরি করা যায়নি'
            : 'Failed to generate APK project'
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDirectApkDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const startingText = lang === 'bn' ? 'ডাউনলোড শুরু হচ্ছে…' : 'Starting download…';
    setApkDownloadNotice(startingText);
    await triggerOfficialApkDownload(lang, (msg) => {
      setApkDownloadNotice(msg);
      onNotify?.(msg);
    });
    window.setTimeout(() => {
      setApkDownloadNotice((prev) => (prev === startingText ? null : prev));
    }, 6000);
  };

  const handleExternalOpen = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    e.preventDefault();
    void openExternalLink(url);
  };

  const trimmedPublicUrl = publicDeployUrl.trim();
  const pwabuilderHref =
    isSafeHttpsUrl(trimmedPublicUrl) && !isPrivatePreviewUrl(trimmedPublicUrl)
      ? `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(trimmedPublicUrl)}`
      : null;

  const handleInvalidPwaBuilderClick = (e: React.MouseEvent) => {
    if (pwabuilderHref) {
      setPwabuilderWarning(null);
      return;
    }
    e.preventDefault();
    if (!isSafeHttpsUrl(trimmedPublicUrl)) {
      setPwabuilderWarning(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি পাবলিক https:// লিংক দিন (যেমন https://mr09a.github.io/AN-NAHDA/)।'
          : 'Please enter a valid public https:// URL (e.g. https://mr09a.github.io/AN-NAHDA/).'
      );
      return;
    }
    setPwabuilderWarning(
      lang === 'bn'
        ? 'প্রাইভেট প্রিভিউ লিংক PWABuilder স্ক্যান করতে পারে না। অফিসিয়াল GitHub Pages লিংক (https://mr09a.github.io/AN-NAHDA/) ব্যবহার করুন।'
        : 'Private preview URLs cannot be scanned by PWABuilder. Use your official GitHub Pages URL.'
    );
  };

  const chromeInstallUrl = isPrivatePreview ? OFFICIAL_GITHUB_PAGES_URL : defaultPublicUrl;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2.5 sm:p-4 pt-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="animate-modal-pop bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[94dvh] flex flex-col my-auto overflow-hidden shadow-2xl">
        <div className="px-5 sm:px-6 py-4 bg-[#092C44] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Smartphone className="w-6 h-6 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                {lang === 'bn'
                  ? 'সবচেয়ে সহজে ফ্রি .APK ও মোবাইল অ্যাপ তৈরি'
                  : 'Easiest Free .APK & Android App Setup'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {lang === 'bn'
                  ? 'GitHub Pages পাবলিক লিংক + PWABuilder ১-ক্লিক .APK এবং GitHub ক্লাউড বিল্ডার'
                  : 'GitHub Pages public link + PWABuilder 1-Click .APK & GitHub Cloud Builder'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto text-sm sm:text-base text-slate-700 leading-relaxed">
          {/* Direct official APK download: GitHub latest release asset */}
          <div className="space-y-2.5">
            <a
              href={OFFICIAL_APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => void handleDirectApkDownload(e)}
              className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 px-6 py-3 text-base sm:text-lg font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5C3A] cursor-pointer"
            >
              <Download className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'Android অ্যাপ সরাসরি ডাউনলোড করুন'
                  : 'Direct Download Android App'}
              </span>
            </a>
            {apkDownloadNotice && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-900"
              >
                {apkDownloadNotice}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(buildAppShareMessage({ lang }))}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) =>
                  handleExternalOpen(
                    e,
                    `https://wa.me/?text=${encodeURIComponent(buildAppShareMessage({ lang }))}`
                  )
                }
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'WhatsApp-এ গাইডসহ শেয়ার' : 'Share Guide on WhatsApp'}</span>
              </a>
              <button
                type="button"
                onClick={() => void copyText(buildAppShareMessage({ lang }), 'share_guide')}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedKey === 'share_guide' ? <Check className="w-4 h-4 text-[#136F46]" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedKey === 'share_guide'
                    ? lang === 'bn'
                      ? 'বার্তা কপি হয়েছে'
                      : 'Copied'
                    : lang === 'bn'
                      ? 'পূর্ণ গাইড কপি'
                      : 'Copy Full Guide'}
                </span>
              </button>
              <a
                href={getOfficialReleasePageUrl()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => handleExternalOpen(e, getOfficialReleasePageUrl())}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'সর্বশেষ রিলিজ নোট' : 'Release Notes'}</span>
              </a>
            </div>
          </div>

          {/* Account guidance: own Google / email-password account for everyone */}
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 sm:p-5 space-y-2.5 text-sm sm:text-base">
            <p className="font-bold text-base sm:text-lg text-slate-900">
              {lang === 'bn' ? 'লগইন: সবার নিজের অ্যাকাউন্ট' : 'Sign-in: everyone uses their own account'}
            </p>
            <ul className="list-disc list-inside space-y-1.5 text-slate-800 leading-relaxed">
              <li>
                {lang === 'bn'
                  ? 'অ্যাডমিন ও শিক্ষক: অফিস থেকে আমন্ত্রণ পাওয়া ইমেইলে নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট দিয়ে ঢুকুন।'
                  : 'Admins and teachers: sign in with your own Google / email-password account using the invited email.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'অভিভাবক: মোবাইল নম্বর + সন্তানের রোল নম্বর দিয়ে ঢুকুন, অ্যাকাউন্ট খোলা লাগবে না। শুধু নিজের সন্তানের তথ্য দেখতে পারবেন।'
                  : 'Guardians: sign in with mobile number + your child’s roll number, no account needed. You see only your own child’s data.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'পাসওয়ার্ড কাউকে দেবেন না—অফিসও চাইবে না। পাসওয়ার্ড ভুলে গেলে লগইন পর্দা থেকে নিজে রিসেট করুন। অন্যের ফোনে ঢুকলে কাজ শেষে লগআউট করুন।'
                  : 'Never share your password — the office will never ask for it. Reset it yourself from the sign-in screen if forgotten, and sign out on shared phones.'}
              </li>
            </ul>
          </div>

          {/* Why APK doesn't auto-update & why Google login fails in WebView */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm sm:text-base">
            <p className="font-bold text-slate-900">
              {lang === 'bn'
                ? 'কেন আগে GitHub আপডেট ও Google লগইন সমস্যা হচ্ছিল?'
                : 'Why GitHub updates & Google Login had issues before:'}
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-600">
              <li>
                {lang === 'bn'
                  ? 'আগে .APK ফাইলের ভেতর পুরোনো কোড লক থাকত। এখন প্রতিবার GitHub-এ সেভ করলে অটোমেটিক নতুন Releases-এ .APK তৈরি হবে এবং ফোনের অ্যাপের ভেতরই ১-ক্লিকে "নতুন আপডেট ডাউনলোড" বার দেখাবে।'
                  : 'APK bundles offline code, so GitHub now auto-publishes versioned Releases and the app notifies you with a 1-click APK update banner.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'কোনো ফোনে Google পপআপ লগইন আটকে গেলে একই ইমেইলের ইমেইল-পাসওয়ার্ড লগইন ব্যবহার করুন, অথবা Chrome-এ ওয়েব অ্যাপ খুলে Google দিয়ে ঢুকুন। অভিভাবকরা মোবাইল + রোল দিয়েই ঢুকবেন, তাদের Google লাগবে না।'
                  : 'If Google popup sign-in is blocked on a phone, use email-password sign-in with the same email, or open the web app in Chrome and sign in with Google. Guardians use mobile + roll and do not need Google.'}
              </li>
            </ul>
          </div>

          {/* METHOD 0: Built-in GitHub Repo Capacitor .APK (No Firebase Hosting Needed) */}
          <div className="bg-emerald-50/70 border-2 border-emerald-600/25 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 text-sm">
                  {lang === 'bn'
                    ? '১. সবচেয়ে সহজ: আপনার GitHub থেকেই সরাসরি .APK বানান (Firebase Deploy ছাড়াই)'
                    : '1. Easiest: Direct Capacitor .APK Build on GitHub (No Deploy Needed)'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'প্রোজেক্টের ভেতরেই এখন ঠিক করা APK বিল্ডার (.github/workflows/build-apk.yml) যুক্ত করে দেওয়া হয়েছে। আপনি যদি প্রোজেক্ট GitHub-এ সেভ করেন, অথবা আগে থেকেই GitHub-এ আপনার Repo থাকে, তাহলে নিচের কোডটি main ব্রাঞ্চে .github/workflows/build-apk.yml ফাইলে সেভ করলেই কোনো ক্রস (❌) ছাড়া সবুজ হয়ে আসল .APK নামবে:'
                    : 'A fixed Capacitor workflow (.github/workflows/build-apk.yml) is bundled in this project. Save it to main on GitHub to get your standalone An-Nahda .APK:'}
                </p>
              </div>
            </div>

            <ol className="list-decimal list-inside text-xs sm:text-xs text-slate-700 space-y-1 bg-white border border-emerald-200 rounded-lg p-3">
              <li>
                {lang === 'bn'
                  ? 'আগের খোলা Pull Request (#1) বন্ধ/Close বা Delete করে দিন—কারণ Pull Request-এ "Run workflow" বাটন আসে না।'
                  : 'Close any open Pull Request (#1) — "Run workflow" only appears on the main branch.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'নিচের বাটনে চাপ দিয়ে ঠিক করা কোডটি কপি করে আপনার Repo-এর main ব্রাঞ্চে .github/workflows/build-apk.yml ফাইলে Commit (Save) করুন।'
                  : 'Copy the fixed workflow below and commit it directly to .github/workflows/build-apk.yml on main.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'এবার "Actions" ট্যাবে ঢুকলেই "Build An-Nahda Android APK" ও "Run workflow" বাটন দেখতে পাবেন এবং ৩ মিনিটে An-Nahda-Madrasa-APK ডাউনলোড করতে পারবেন।'
                  : 'Open the "Actions" tab → "Build An-Nahda Android APK" → click "Run workflow" and download An-Nahda-Madrasa-APK.'}
              </li>
            </ol>

            <button
              type="button"
              onClick={() => void copyText(FIXED_GITHUB_WORKFLOW_YAML, 'yml')}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
            >
              {copiedKey === 'yml' ? (
                <Check className="w-4 h-4 text-emerald-200" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>
                {copiedKey === 'yml'
                  ? lang === 'bn'
                    ? 'ঠিক করা build-apk.yml কপি হয়েছে!'
                    : 'Fixed build-apk.yml Copied!'
                  : lang === 'bn'
                    ? 'ঠিক করা build-apk.yml কোড কপি করুন (GitHub-এর জন্য)'
                    : 'Copy Fixed build-apk.yml for GitHub'}
              </span>
            </button>
          </div>

          {isPrivatePreview && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {lang === 'bn'
                    ? 'অফিসিয়াল পাবলিক লিংক ব্যবহার করুন'
                    : 'Use Your Official Public Link'}
                </p>
                <p className="mt-1 text-amber-900">
                  {lang === 'bn'
                    ? 'সবার সাথে শেয়ার বা APK বানানোর জন্য সবসময় আপনার অফিসিয়াল GitHub Pages লিংক (https://mr09a.github.io/AN-NAHDA/) ব্যবহার করুন।'
                    : 'Always use your official GitHub Pages URL (https://mr09a.github.io/AN-NAHDA/) for sharing and APK packaging.'}
                </p>
              </div>
            </div>
          )}

          {/* METHOD 1: Official GitHub Pages Public Link + 1-Click PWABuilder .APK */}
          <div className="bg-slate-50 border-2 border-[#092C44]/15 rounded-xl p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <Globe className="w-5 h-5 text-[#092C44] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900 text-sm">
                    {lang === 'bn'
                      ? '২. GitHub Pages পাবলিক লিংক + ১-ক্লিকে PWABuilder .APK'
                      : '2. Official GitHub Pages + 1-Click PWABuilder .APK'}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {lang === 'bn'
                      ? 'আপনার আন-নাহদা অ্যাপের অফিসিয়াল ওয়েব ঠিকানা (https://mr09a.github.io/AN-NAHDA/) দিয়ে সরাসরি PWABuilder থেকেও .APK বানাতে পারেন।'
                      : 'Use your official An-Nahda web address (https://mr09a.github.io/AN-NAHDA/) to check manifest health or package via PWABuilder.'}
                  </p>
                </div>
              </div>
            </div>

            {/* পাবলিক লিংক GitHub Pages থেকে আসে; Firebase deploy লাগে না */}
            <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2.5">
              {lang === 'bn'
                ? 'এই পাবলিক লিংকটি GitHub Pages থেকে চলে এবং GitHub-এ আপডেট গেলেই নিজে থেকে হালনাগাদ হয় — আলাদা কোনো deploy কমান্ড চালাতে হবে না।'
                : 'This public link runs on GitHub Pages and updates itself whenever GitHub is updated — no separate deploy command is needed.'}
            </p>

            {/* Public URL + Live Manifest Probe + PWABuilder */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                {lang === 'bn'
                  ? 'পাবলিক অ্যাপ লিংক (PWABuilder-এর জন্য):'
                  : 'Public App URL (for PWABuilder):'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={publicDeployUrl}
                  onChange={(e) => {
                    setPublicDeployUrl(e.target.value);
                    setLiveStatus('idle');
                    setPwabuilderWarning(null);
                  }}
                  placeholder={OFFICIAL_GITHUB_PAGES_URL}
                  className="flex-1 min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
                <button
                  type="button"
                  disabled={checkingLive}
                  onClick={() => void handleCheckPublicManifest()}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingLive ? 'animate-spin' : ''}`} />
                  <span>{lang === 'bn' ? 'লাইভ চেক' : 'Check Live'}</span>
                </button>
              </div>

              {liveStatus === 'ready' && (
                <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? 'লিংকটি পাবলিকভাবে লাইভ আছে! এখন নিচের বাটনে চাপ দিয়ে .APK ডাউনলোড করুন।'
                      : 'Public manifest is live! Click below to package your .APK.'}
                  </span>
                </p>
              )}
              {liveStatus === 'not_ready' && !pwabuilderWarning && (
                <p className="text-xs font-medium text-amber-800">
                  {lang === 'bn'
                    ? 'এই পাবলিক লিংকটি এখনো লাইভ দেখাচ্ছে না। অফিসিয়াল GitHub Pages লিংকটি ঠিক আছে কি না দেখুন, অথবা নিচের ২ নম্বর GitHub বিল্ডার ব্যবহার করুন।'
                    : 'This public link does not look live yet. Check the official GitHub Pages link, or use Method 2 (GitHub Builder) below.'}
                </p>
              )}
              {pwabuilderWarning && (
                <p className="text-xs text-red-600 font-medium">{pwabuilderWarning}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={pwabuilderHref || '#'}
                target={pwabuilderHref ? '_blank' : undefined}
                rel={pwabuilderHref ? 'noopener noreferrer' : undefined}
                onClick={handleInvalidPwaBuilderClick}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E]"
              >
                <ExternalLink className="w-4 h-4" />
                <span>
                  {lang === 'bn'
                    ? 'PWABuilder থেকে .APK ডাউনলোড'
                    : 'Build .APK on PWABuilder'}
                </span>
              </a>
              <button
                type="button"
                onClick={() => void copyText(publicDeployUrl.trim(), 'public')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                {copiedKey === 'public' ? (
                  <Check className="w-4 h-4 text-emerald-700" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {copiedKey === 'public'
                    ? lang === 'bn'
                      ? 'লিংক কপি হয়েছে'
                      : 'URL Copied'
                    : lang === 'bn'
                      ? 'পাবলিক লিংক কপি'
                      : 'Copy Public URL'}
                </span>
              </button>
            </div>
          </div>

          {/* METHOD 2: Free Downloadable Android APK Project (.zip) with GitHub Actions Cloud Builder */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <FolderArchive className="w-5 h-5 text-[#092C44] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 text-sm">
                  {lang === 'bn'
                    ? '৩. বিকল্প ফ্রি ক্লাউড .APK বিল্ডার (.zip প্যাকেজ)'
                    : '3. Free Cloud Android APK Project (.zip)'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'Firebase ডিপ্লয় ছাড়াও ফ্রি GitHub অ্যাকাউন্ট ব্যবহার করে মোবাইল থেকেই আসল app-debug.apk ফাইল বানাতে নিচের ZIP ডাউনলোড করুন:'
                    : 'Download this ready-to-compile Android WebView project and build app-debug.apk in 2 minutes for free using GitHub Actions:'}
                </p>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  {lang === 'bn'
                    ? 'APK-এর ভেতর যে লাইভ লিংক চলবে:'
                    : 'Live App URL embedded in APK:'}
                </label>
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setApkProjectUrl(OFFICIAL_GITHUB_PAGES_URL)}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      apkProjectUrl === OFFICIAL_GITHUB_PAGES_URL
                        ? 'bg-[#092C44] text-white border-[#092C44]'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    An-Nahda GitHub Pages
                  </button>
                </div>
              </div>
              <input
                type="url"
                value={apkProjectUrl}
                onChange={(e) => setApkProjectUrl(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
              />
            </div>

            <button
              type="button"
              disabled={downloadingZip}
              onClick={() => void handleDownloadApkProject()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {downloadingZip
                  ? lang === 'bn'
                    ? 'প্যাকেজ তৈরি হচ্ছে...'
                    : 'Generating ZIP...'
                  : lang === 'bn'
                    ? 'ফ্রি Android APK বিল্ডার (.zip) ডাউনলোড করুন'
                    : 'Download Free Android APK Project (.zip)'}
              </span>
            </button>

            <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1 pt-0.5">
              <li>
                {lang === 'bn'
                  ? 'ডাউনলোড করা ZIP ফাইল আনজিপ করে (.github ফোল্ডারসহ) GitHub (github.com)-এ একটি ফ্রি রিপোজিটরিতে আপলোড করুন।'
                  : 'Unzip and upload all files (including .github folder) to a free GitHub repository.'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'GitHub-এর "Actions" ট্যাবে গিয়ে ২ মিনিট অপেক্ষা করলেই সরাসরি "An-Nahda-Madrasa-APK" ডাউনলোড হয়ে যাবে।'
                  : 'Open the "Actions" tab on GitHub and download "An-Nahda-Madrasa-APK" in ~2 minutes.'}
              </li>
            </ol>
          </div>

          {/* METHOD 3: Instant Chrome Standalone WebAPK */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 text-sm">
                  {lang === 'bn'
                    ? '৪. এখনই ফোনে Chrome-ছাড়া অ্যাপ ইনস্টল (কোনো বিল্ড ছাড়াই)'
                    : '4. Instant Standalone App Install (Right Now)'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'নিচের বাটনে চাপ দিয়ে সরাসরি আপনার অফিসিয়াল Chrome/GitHub Pages লিংক ওপেন করে ⋮ → "Install app" চাপুন।'
                    : 'Open the official GitHub Pages link in Chrome and tap ⋮ → "Install app" for a standalone app experience.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {isInstallable && !isInstalled ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'bn' ? '১-ক্লিকে ইনস্টল করুন' : 'Install App (1-Click)'}</span>
                </button>
              ) : (
                <a
                  href={chromeInstallUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? 'Chrome-এ ওপেন করে ইনস্টল করুন'
                      : 'Open in Chrome to Install'}
                  </span>
                </a>
              )}

              <button
                type="button"
                onClick={() => void copyText(chromeInstallUrl, 'url')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100/50 cursor-pointer"
              >
                {copiedKey === 'url' ? (
                  <Check className="w-4 h-4 text-emerald-700" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {isIOS
                    ? 'Safari → Share → Add to Home'
                    : copiedKey === 'url'
                      ? lang === 'bn'
                        ? 'লিংক কপি হয়েছে'
                        : 'Link Copied'
                      : lang === 'bn'
                        ? 'শেয়ার্ড লিংক কপি করুন'
                        : 'Copy Shared Link'}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] px-6 py-3 text-base font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors cursor-pointer"
          >
            {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
