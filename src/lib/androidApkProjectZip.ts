// Pure TypeScript zero-dependency ZIP (STORE method) builder + real Android WebView APK project generator
import { getAssetUrl } from './appVersion';
import { isSafeHttpsUrl } from './security';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  path: string;
  content: string | Uint8Array;
}

export function createZipBlob(entries: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes =
      typeof entry.content === 'string'
        ? encoder.encode(entry.content)
        : entry.content;
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression method: 0 = STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const c of centralChunks) centralSize += c.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localChunks.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer),
    ...centralChunks.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer),
    endRecord.buffer.slice(endRecord.byteOffset, endRecord.byteOffset + endRecord.byteLength) as ArrayBuffer,
  ];

  return new Blob(blobParts, { type: 'application/zip' });
}

export async function generateAndroidApkProjectZip(
  liveAppUrl: string
): Promise<Blob> {
  const trimmedUrl = liveAppUrl.trim();
  if (!isSafeHttpsUrl(trimmedUrl)) {
    throw new Error('অকার্যকর লিংক: অনুগ্রহ করে একটি নিরাপদ https:// লিংক দিন।');
  }
  const sanitizedUrl = trimmedUrl.replace(/["'<>\\]/g, '');

  let iconBytes: Uint8Array | null = null;
  try {
    const resp = await fetch(getAssetUrl('pwa-512x512.png'));
    if (resp.ok) {
      iconBytes = new Uint8Array(await resp.arrayBuffer());
    }
  } catch {
    iconBytes = null;
  }

  const files: ZipEntryInput[] = [
    {
      path: 'settings.gradle.kts',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "AnNahdaMadrasa"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      content: `plugins {
    id("com.android.application") version "8.5.2" apply false
}
`,
    },
    {
      path: 'gradle.properties',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'app/build.gradle.kts',
      content: `plugins {
    id("com.android.application")
}

android {
    namespace = "com.annahda.madrasa.portal"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.annahda.madrasa.portal"
        minSdk = 24
        targetSdk = 34
        versionCode = (System.getenv("APK_VERSION_CODE")?.toIntOrNull() ?: ${200000000 + Math.floor(Date.now() / 100000)})
        versionName = "2.0.\${System.getenv("GITHUB_RUN_NUMBER") ?: "0"}"
    }

    signingConfigs {
        create("release") {
            storeFile = file(System.getenv("ANDROID_RELEASE_KEYSTORE_PATH") ?: "release.keystore")
            storePassword = System.getenv("ANDROID_RELEASE_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("ANDROID_RELEASE_KEY_ALIAS")
            keyPassword = System.getenv("ANDROID_RELEASE_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
}
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.AppCompat.Light.NoActionBar"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

</manifest>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">An-Nahda Madrasa</string>
</resources>
`,
    },
    {
      path: 'app/src/main/java/com/annahda/madrasa/portal/MainActivity.java',
      content: `package com.annahda.madrasa.portal;

import android.annotation.SuppressLint;
import android.app.DownloadManager;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.content.ContentValues;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;
import java.io.OutputStream;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {

    private static final String APP_URL = "${sanitizedUrl}";
    private WebView webView;

    private class AndroidPrintBridge {
        @JavascriptInterface
        public String saveDocument(final String filename, final String contentBase64, final String mimeType) {
            try {
                byte[] bytes = Base64.decode(contentBase64, Base64.DEFAULT);
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/An-Nahda");
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return "";
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) return "";
                    out.write(bytes);
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "ডাউনলোড হয়েছে: " + filename, Toast.LENGTH_LONG).show());
                return uri.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void printPage(final String jobTitle) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                if (pm != null && webView != null) {
                    String name = (jobTitle != null && !jobTitle.trim().isEmpty())
                        ? jobTitle.trim()
                        : "An-Nahda-Document";
                    pm.print(name, webView.createPrintDocumentAdapter(name), new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setMinMargins(new PrintAttributes.Margins(315, 315, 315, 315))
                        .build());
                }
            });
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#092C44"));

        webView = new WebView(this);
        setContentView(webView);
        webView.addJavascriptInterface(new AndroidPrintBridge(), "AndroidPrint");

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);
        // Strip "; wv" marker so Google Sign-In works cleanly
        String ua = settings.getUserAgentString().replace("; wv", "");
        settings.setUserAgentString(ua);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("tel".equals(scheme) || "mailto".equals(scheme)) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                WebView popup = new WebView(MainActivity.this);
                popup.getSettings().setJavaScriptEnabled(true);
                popup.getSettings().setDomStorageEnabled(true);
                popup.getSettings().setUserAgentString(settings.getUserAgentString());
                popup.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        view.loadUrl(req.getUrl().toString());
                        return true;
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popup);
                resultMsg.sendToTarget();
                return true;
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url != null && url.startsWith("http")) {
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setMimeType(mimeType);
                req.addRequestHeader("User-Agent", userAgent);
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS,
                    URLUtil.guessFileName(url, contentDisposition, mimeType)
                );
                DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                if (dm != null) dm.enqueue(req);
            }
        });

        webView.loadUrl(APP_URL);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){if(typeof window.__annahdaHandleBack==='function'){return window.__annahdaHandleBack()?'handled':'exit';}return 'missing';})()",
                    value -> {
                        if ("\"handled\"".equals(value)) {
                            return;
                        }
                        if ("\"exit\"".equals(value)) {
                            try {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            } finally {
                                setEnabled(true);
                            }
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else if (false) {
                            try {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            } finally {
                                setEnabled(true);
                            }
                        }
                    }
                );
            }
        });
    }
}
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      content: `name: Build Free Android APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

permissions:
  contents: read

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout source
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Compute monotonic version
        run: |
          COUNT=$(git rev-list --count HEAD)
          echo "APK_VERSION_CODE=$((200000000 + COUNT))" >> "$GITHUB_ENV"
          echo "GITHUB_RUN_NUMBER=$COUNT" >> "$GITHUB_ENV"

      - name: Restore permanent release keystore (fail closed)
        env:
          ANDROID_RELEASE_KEYSTORE_BASE64: \${{ secrets.ANDROID_RELEASE_KEYSTORE_BASE64 }}
          ANDROID_KEYSTORE_BASE64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          ANDROID_RELEASE_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEYSTORE_PASSWORD }}
          ANDROID_RELEASE_KEY_ALIAS: \${{ secrets.ANDROID_RELEASE_KEY_ALIAS }}
          ANDROID_RELEASE_KEY_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEY_PASSWORD }}
          ANDROID_RELEASE_CERT_SHA256: \${{ vars.ANDROID_RELEASE_CERT_SHA256 }}
        run: |
          KEYSTORE_BASE64="\${ANDROID_RELEASE_KEYSTORE_BASE64:-\$ANDROID_KEYSTORE_BASE64}"
          for value in "\$KEYSTORE_BASE64" "\$ANDROID_RELEASE_KEYSTORE_PASSWORD" "\$ANDROID_RELEASE_KEY_ALIAS" "\$ANDROID_RELEASE_KEY_PASSWORD" "\$ANDROID_RELEASE_CERT_SHA256"; do
            if [ -z "\$value" ]; then echo "ERROR: permanent signing secret/variable missing; refusing to generate a new key"; exit 1; fi
          done
          printf '%s' "\$KEYSTORE_BASE64" | base64 -d > "\$RUNNER_TEMP/release.keystore"
          chmod 600 "\$RUNNER_TEMP/release.keystore"
          echo "ANDROID_RELEASE_KEYSTORE_PATH=\$RUNNER_TEMP/release.keystore" >> "\$GITHUB_ENV"

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Setup Android SDK 34
        run: |
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "ANDROID_HOME=\$SDK_DIR" >> "\$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=\$SDK_DIR" >> "\$GITHUB_ENV"
          echo "sdk.dir=\$SDK_DIR" > local.properties
          SDKMGR="\$(find "\$SDK_DIR/cmdline-tools" -name sdkmanager -type f | head -n 1)"
          (yes || true) | "\$SDKMGR" --licenses >/dev/null 2>&1 || true
          "\$SDKMGR" "platform-tools" "platforms;android-34" "build-tools;34.0.0"

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Build signed release APK
        env:
          ANDROID_RELEASE_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEYSTORE_PASSWORD }}
          ANDROID_RELEASE_KEY_ALIAS: \${{ secrets.ANDROID_RELEASE_KEY_ALIAS }}
          ANDROID_RELEASE_KEY_PASSWORD: \${{ secrets.ANDROID_RELEASE_KEY_PASSWORD }}
        run: gradle assembleRelease --no-daemon

      - name: Verify package and permanent signing certificate
        env:
          ANDROID_RELEASE_CERT_SHA256: \${{ vars.ANDROID_RELEASE_CERT_SHA256 }}
        run: |
          APK=app/build/outputs/apk/release/app-release.apk
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          BADGING="\$("\$SDK_DIR/build-tools/34.0.0/aapt2" dump badging "\$APK")"
          echo "\$BADGING" | head -n 1
          echo "\$BADGING" | grep -q "name='com.annahda.madrasa.portal'" || { echo "ERROR: package ID changed"; exit 1; }
          CERT_INFO="\$("\$SDK_DIR/build-tools/34.0.0/apksigner" verify --print-certs "\$APK")"
          echo "\$CERT_INFO"
          ACTUAL=\$(echo "\$CERT_INFO" | grep -m1 "SHA-256 digest:" | sed 's/.*SHA-256 digest:[[:space:]]*//' | tr -d '[:space:]:' | tr '[:lower:]' '[:upper:]')
          EXPECTED=\$(echo "\$ANDROID_RELEASE_CERT_SHA256" | tr -d '[:space:]:' | tr '[:lower:]' '[:upper:]')
          if [ -z "\$ACTUAL" ] || [ "\$ACTUAL" != "\$EXPECTED" ]; then echo "ERROR: signing certificate mismatch"; exit 1; fi

      - name: Upload downloadable APK
        uses: actions/upload-artifact@v4
        with:
          name: An-Nahda-Madrasa-APK
          path: app/build/outputs/apk/release/app-release.apk

      - name: Remove keystore
        if: always()
        run: rm -f "\$RUNNER_TEMP/release.keystore"
`,
    },
    {
      path: 'README.txt',
      content: `An-Nahda Global Model Madrasa — Free Android APK Builder Package
=================================================================

App URL inside APK: ${sanitizedUrl}

Option 1 (100% Free Cloud APK Build via GitHub — No PC or Android Studio Needed):
1. Create a free repository on GitHub (github.com).
2. Upload all files from this extracted folder (including the ".github" folder).
3. Go to the "Actions" tab on GitHub -> click the running workflow -> after ~2 minutes,
   add the permanent signing secrets/variable first, then download "An-Nahda-Madrasa-APK" containing "app-release.apk"!
4. Install "app-release.apk" on any Android phone. All data syncs live online with Firebase.

Option 2 (Android Studio on PC):
1. Open this folder in Android Studio.
2. Click Build -> Build Bundle(s) / APK(s) -> Build APK(s).
`,
    },
  ];

  if (iconBytes) {
    files.push({
      path: 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png',
      content: iconBytes,
    });
  }

  return createZipBlob(files);
}
