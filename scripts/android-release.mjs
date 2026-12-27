// স্থায়ী — বদলানো নিষেধ: APK-তে PDF সরাসরি Download/An-Nahda ফোল্ডারে সেভ ও ব্যাক বাটনের ব্যবস্থা। কেউ এখানে হাত দেবে না।
// Android release identity helpers.
//
// PERMANENT IDENTITY — never change PACKAGE_ID. Android treats a different
// package ID (or a different signing certificate) as a completely different
// app, so changing either forces every user to uninstall/reinstall.
//
// Version scheme (deterministic + monotonic along `main` history):
//   buildNumber  = git commit count of HEAD (fetch-depth: 0 in CI)
//   versionName  = 2.0.<buildNumber>          e.g. 2.0.27
//   versionCode  = 200_000_000 + buildNumber  e.g. 200000027
// The 200,000,000 base is safely above every legacy time-based versionCode
// (epoch-seconds/10 was ~179,700,000 in Dec 2026) and far below Android's
// 2,100,000,000 limit. Re-running CI for the same commit reproduces the
// exact same version; every merge to main increases it.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PACKAGE_ID = 'com.annahda.madrasa.portal';
export const VERSION_CODE_BASE = 200_000_000;
export const VERSION_CODE_MAX = 2_100_000_000;


const SAVE_PLUGIN_JAVA = `package com.annahda.madrasa.portal;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
@CapacitorPlugin(name = "AnNahdaGoogleAuth")
public class SaveDocumentPlugin extends Plugin {
    @PluginMethod
    public void saveDocument(PluginCall call) {
        String filename = call.getString("filename", "document.pdf");
        String base64 = call.getString("contentBase64", "");
        String content = call.getString("content", "");
        String mimeType = call.getString("mimeType", "application/pdf");
        try {
            byte[] bytes = base64 != null && !base64.isEmpty()
                ? Base64.decode(base64, Base64.DEFAULT)
                : content.getBytes("UTF-8");
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/An-Nahda");
            Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) { call.reject("save/failed"); return; }
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                if (out == null) { call.reject("save/failed"); return; }
                out.write(bytes);
            }
            getActivity().runOnUiThread(() -> Toast.makeText(getContext(), "\u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 \u09b9\u09af\u09bc\u09c7\u099b\u09c7: " + filename, Toast.LENGTH_LONG).show());
            JSObject ret = new JSObject();
            ret.put("filename", filename);
            ret.put("folder", "Downloads/An-Nahda");
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("save/failed", e);
        }
    }
}
`;

function injectNativeSavePlugin(gradlePath) {
  const appDir = dirname(dirname(gradlePath));
  const pkgDir = join(appDir, 'src/main/java/com/annahda/madrasa/portal');
  mkdirSync(pkgDir, { recursive: true });
  writeFileSync(join(pkgDir, 'SaveDocumentPlugin.java'), SAVE_PLUGIN_JAVA);
  const mainPath = join(pkgDir, 'MainActivity.java');
  if (existsSync(mainPath)) {
    let main = readFileSync(mainPath, 'utf8');
    if (!main.includes('SaveDocumentPlugin')) {
      main = main.replace(
        'public class MainActivity extends BridgeActivity {',
        'public class MainActivity extends BridgeActivity {\n    @Override public void onCreate(android.os.Bundle savedInstanceState) { registerPlugin(SaveDocumentPlugin.class); super.onCreate(savedInstanceState); }'
      );
      writeFileSync(mainPath, main);
    }
  }
  console.log('Injected native PDF save plugin');
}

export function computeAndroidVersion(commitCount) {
  const count = Number(commitCount);
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Invalid git commit count: ${commitCount}`);
  }
  const versionCode = VERSION_CODE_BASE + count;
  if (versionCode > VERSION_CODE_MAX) {
    throw new Error(`versionCode ${versionCode} exceeds Android limit ${VERSION_CODE_MAX}`);
  }
  const versionName = `2.0.${count}`;
  return { buildNumber: count, versionCode, versionName, tag: `v${versionName}` };
}

export function assertPackageId(actual, source = 'config') {
  if (actual !== PACKAGE_ID) {
    throw new Error(
      `PERMANENT PACKAGE ID GUARD: ${source} has "${actual ?? ''}", expected "${PACKAGE_ID}". ` +
        'Changing the package ID breaks in-place updates for every installed user. Refusing to build.'
    );
  }
  return actual;
}

export function checkCapacitorConfig(config) {
  assertPackageId(config?.appId, 'capacitor.config.json appId');
  if (!config?.webDir) throw new Error('capacitor.config.json is missing webDir');
  return config;
}

/**
 * Patch the Capacitor-generated android/app/build.gradle:
 *  - assert applicationId is the permanent package ID
 *  - set versionCode/versionName
 *  - add a `release` signing config that reads the keystore path and all
 *    passwords from environment variables (CI secrets). No secret value is
 *    ever written into the file, and a missing env var fails the Gradle
 *    build instead of silently falling back to a debug key.
 */
export function patchBuildGradle(gradle, { versionCode, versionName }) {
  const appIdMatch = gradle.match(/applicationId\s*=?\s*"([^"]+)"/);
  if (!appIdMatch) throw new Error('applicationId not found in build.gradle');
  assertPackageId(appIdMatch[1], 'build.gradle applicationId');

  if (!/versionCode\s*=?\s*\d+/.test(gradle)) throw new Error('versionCode not found in build.gradle');
  if (!/versionName\s*=?\s*"[^"]*"/.test(gradle)) throw new Error('versionName not found in build.gradle');

  let out = gradle
    .replace(/versionCode\s*=?\s*\d+/, `versionCode ${versionCode}`)
    .replace(/versionName\s*=?\s*"[^"]*"/, `versionName "${versionName}"`);

  if (!out.includes('signingConfigs')) {
    const signingBlock = [
      '    signingConfigs {',
      '        release {',
      '            storeFile file(System.getenv("ANDROID_RELEASE_KEYSTORE_PATH"))',
      '            storePassword System.getenv("ANDROID_RELEASE_KEYSTORE_PASSWORD")',
      '            keyAlias System.getenv("ANDROID_RELEASE_KEY_ALIAS")',
      '            keyPassword System.getenv("ANDROID_RELEASE_KEY_PASSWORD")',
      '        }',
      '    }',
      '',
    ].join('\n');
    if (!/^\s*buildTypes\s*\{/m.test(out)) throw new Error('buildTypes block not found in build.gradle');
    out = out.replace(/^(\s*buildTypes\s*\{)/m, `${signingBlock}$1`);
  }

  // Wire the release build type to the release signing config (once).
  if (!/signingConfig\s*=?\s*signingConfigs\.release/.test(out)) {
    const releaseBlock = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{)/;
    if (!releaseBlock.test(out)) throw new Error('buildTypes.release block not found in build.gradle');
    out = out.replace(releaseBlock, '$1\n            signingConfig signingConfigs.release');
  }

  // Fail closed: never let a debug signing config creep into a release build.
  if (/signingConfigs\.debug/.test(out) || /debug\.keystore/.test(out)) {
    throw new Error('Debug signing config found in build.gradle; refusing to build a release APK with it.');
  }
  return out;
}

export function normalizeFingerprint(raw) {
  return String(raw ?? '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
}

export function assertFingerprintMatch(actualRaw, expectedRaw, what = 'APK signing certificate') {
  const actual = normalizeFingerprint(actualRaw);
  const expected = normalizeFingerprint(expectedRaw);
  if (!expected) {
    throw new Error(
      'Expected signing fingerprint is not set. Set the GitHub Actions variable ' +
        'ANDROID_RELEASE_CERT_SHA256 (see docs/ANDROID_APK_RELEASE.md) before building.'
    );
  }
  if (expected.length !== 64) {
    throw new Error(`Expected signing fingerprint must be a SHA-256 (64 hex chars), got ${expected.length}.`);
  }
  if (!actual) throw new Error(`Could not read ${what} SHA-256 fingerprint.`);
  if (actual !== expected) {
    throw new Error(
      `SIGNING FINGERPRINT MISMATCH for ${what}: expected ${expected}, got ${actual}. ` +
        'Refusing to publish an APK that cannot update over the installed app.'
    );
  }
  return actual;
}

/** Parse `aapt2 dump badging` output and verify package/version identity. */
export function verifyBadging(badging, { versionCode, versionName }) {
  const firstLine = String(badging).split('\n')[0] ?? '';
  const pkg = firstLine.match(/name='([^']+)'/)?.[1];
  const code = firstLine.match(/versionCode='([^']+)'/)?.[1];
  const name = firstLine.match(/versionName='([^']+)'/)?.[1];
  assertPackageId(pkg, 'APK badging package');
  if (String(versionCode) !== code) {
    throw new Error(`APK versionCode mismatch: expected ${versionCode}, got ${code ?? '(none)'}`);
  }
  if (versionName && versionName !== name) {
    throw new Error(`APK versionName mismatch: expected ${versionName}, got ${name ?? '(none)'}`);
  }
  if (/\btestOnly\b/.test(badging)) throw new Error('APK is marked testOnly; refusing to publish.');
  return { packageId: pkg, versionCode: Number(code), versionName: name };
}

function main(argv) {
  const [command, ...args] = argv;
  if (command === 'version') {
    const v = computeAndroidVersion(args[0]);
    // KEY=value lines, safe to append to $GITHUB_ENV.
    console.log(`APK_BUILD_NUMBER=${v.buildNumber}`);
    console.log(`APK_VERSION_CODE=${v.versionCode}`);
    console.log(`APK_VERSION_NAME=${v.versionName}`);
    console.log(`APK_RELEASE_TAG=${v.tag}`);
  } else if (command === 'check-config') {
    const config = JSON.parse(readFileSync(args[0], 'utf8'));
    checkCapacitorConfig(config);
    console.log(`capacitor.config.json OK: appId=${config.appId}`);
  } else if (command === 'patch-gradle') {
    const [path, versionCode, versionName] = args;
    const patched = patchBuildGradle(readFileSync(path, 'utf8'), {
      versionCode: Number(versionCode),
      versionName,
    });
    writeFileSync(path, patched);
    injectNativeSavePlugin(path);
    console.log(`Patched ${path}: versionCode=${versionCode} versionName=${versionName} package=${PACKAGE_ID}`);
  } else if (command === 'verify-badging') {
    const [versionCode, versionName] = args;
    const badging = readFileSync(0, 'utf8');
    const result = verifyBadging(badging, { versionCode: Number(versionCode), versionName });
    console.log(`APK identity OK: package=${result.packageId} versionCode=${result.versionCode} versionName=${result.versionName}`);
  } else if (command === 'check-fingerprint') {
    const [actual, expected] = args;
    const fp = assertFingerprintMatch(actual, expected);
    console.log(`Signing fingerprint OK: ${fp}`);
  } else {
    console.error('Usage: android-release.mjs <version|check-config|patch-gradle|verify-badging|check-fingerprint> ...');
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
