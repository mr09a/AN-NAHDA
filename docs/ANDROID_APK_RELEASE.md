# Android APK — স্থায়ী পরিচয়, সাইনিং ও আপডেট (Permanent identity, signing & updates)

## স্থায়ী নিয়ম (কখনো বদলানো যাবে না)

| জিনিস | মান |
|---|---|
| Package ID | `com.annahda.madrasa.portal` — **চিরস্থায়ী, কখনো বদলাবেন না** |
| Signing key | একটি মাত্র release keystore, শুধু GitHub Actions Secrets-এ |
| Version | `versionName = 1.0.<main-এর commit সংখ্যা>`, `versionCode = 200000000 + commit সংখ্যা` |
| Update source | GitHub Releases-এর latest `An-Nahda-Madrasa.apk` |

Package ID বা signing certificate বদলালে Android সেটিকে **সম্পূর্ণ নতুন অ্যাপ**
মনে করে — তখন প্রত্যেক ব্যবহারকারীকে পুরনো অ্যাপ মুছে (uninstall) নতুন করে
ইনস্টল করতে হয়। এজন্যই workflow-তে guard আছে: package ID মিল না হলে,
secret না থাকলে, বা fingerprint মিল না হলে build **fail** হবে এবং কোনো
release প্রকাশ হবে না। Debug key বা Actions cache-এর উপর আর নির্ভর করা হয় না
(cache মুছে গেলেই আগে signing key হারিয়ে যাওয়ার ঝুঁকি ছিল)।

Version উদাহরণ: main-এ ২৭টি commit থাকলে `v1.0.27`, versionCode `200000027`।
একই commit আবার build করলে একই version আসে (deterministic); প্রতিটি merge-এ
version বাড়ে (monotonic)। পুরনো time-based versionCode (~179,700,000) থেকে
200,000,000-ভিত্তিক নতুন scheme সবসময় বড়, তাই আপডেট ইনস্টল হবে।

## প্রথমবার setup (একবারই করতে হবে)

### ১) Release keystore তৈরি করুন (নিজের কম্পিউটারে)

Java (JDK 17+) লাগবে। শক্তিশালী password দিন এবং password manager-এ রাখুন:

```bash
keytool -genkeypair -v \
  -keystore annahda-release.keystore \
  -alias annahda-release \
  -keyalg RSA -keysize 4096 -validity 10950 \
  -dname "CN=An-Nahda Global Model Madrasa, O=An-Nahda, C=BD"
```

### ২) Fingerprint বের করুন (এটি public, গোপন নয়)

```bash
keytool -list -v -keystore annahda-release.keystore -alias annahda-release
# "SHA256:" লাইনের মানটাই fingerprint
```

### ৩) GitHub-এ Secrets ও Variable বসান

Repository → **Settings → Secrets and variables → Actions**:

**Secrets** (New repository secret):

| নাম | মান |
|---|---|
| `ANDROID_RELEASE_KEYSTORE_BASE64` | keystore ফাইলের base64 (নিচে দেখুন) |
| `ANDROID_RELEASE_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_RELEASE_KEY_ALIAS` | `annahda-release` |
| `ANDROID_RELEASE_KEY_PASSWORD` | key password (সাধারণত keystore password-এর সমান রাখা হয়) |

**Variables** ট্যাবে (New repository variable):

| নাম | মান |
|---|---|
| `ANDROID_RELEASE_CERT_SHA256` | ধাপ ২-এর SHA-256 fingerprint (কোলনসহ বা ছাড়া, দুটোই চলবে) |

Base64 বানানো:

```bash
# Linux / macOS
base64 -w0 annahda-release.keystore   # macOS: base64 -i annahda-release.keystore
```

```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("annahda-release.keystore")) | Set-Clipboard
```

### ৪) Backup — সবচেয়ে গুরুত্বপূর্ণ

- `annahda-release.keystore` ফাইল + দুটি password **কমপক্ষে দুটি আলাদা নিরাপদ
  জায়গায়** রাখুন (যেমন password manager + অফলাইন USB/ড্রাইভ)।
- Keystore বা password **হারালে আর কখনো** এই অ্যাপের আপডেট দেওয়া যাবে না —
  সবাইকে uninstall করে নতুন অ্যাপ নিতে হবে। GitHub secret থেকে ফাইল ফেরত
  পাওয়া যায় না।
- Keystore ফাইল **কখনো git-এ commit করবেন না**, কারো সাথে share করবেন না।
  (`.gitignore`-এ `*.keystore`/`*.jks`/`*.apk` বাদ দেওয়া আছে।)

### ৫) প্রথম release

Secrets বসানোর পর main-এ merge হলেই (বা Actions → *Build An-Nahda Android
APK* → Run workflow) workflow signed APK বানিয়ে GitHub Release প্রকাশ করবে।
কোনো secret/variable বাদ থাকলে workflow লাল (fail) হবে এবং কোন নামটি বাদ
আছে তা log-এ লিখবে — ভুল/অন্য key দিয়ে release কখনোই বের হবে না।

> **প্রথমবারের সতর্কতা:** আগের APK (যেমন v1.0.12) যদি অন্য (debug/cache) key
> দিয়ে sign করা হয়ে থাকে এবং সেই key-এর স্থায়ী কপি Secrets-এ না থাকে, তাহলে
> নতুন release key-এর প্রথম APK-টি পুরনো অ্যাপের উপর সরাসরি ইনস্টল হবে না —
> ব্যবহারকারীদের **একবার** পুরনো অ্যাপ uninstall করে নতুনটি ইনস্টল করতে হবে।
> এরপর থেকে প্রতিটি আপডেট অ্যাপের ভেতরের নোটিশ থেকেই, uninstall ছাড়া হবে।
>
> পুরনো key-ই যদি Secrets-এ থাকে (আগের `ANDROID_KEYSTORE_BASE64` secret —
> workflow সেটিও গ্রহণ করে), তাহলে তার alias/password-ই উপরের secret-গুলোতে
> বসান এবং fingerprint variable-এ পুরনো release-এর fingerprint দিন; মিল না
> হলে workflow fail করে জানিয়ে দেবে, ভুল release বের হবে না।

## আপডেট কীভাবে কাজ করে

1. main-এ merge → workflow test + build + verify (package, versionCode,
   fingerprint) → GitHub Release (`v1.0.<commit-count>`)।
2. Android অ্যাপ চালু হলে GitHub Releases-এর latest release দেখে। Release-এর
   versionCode ইনস্টল করা অ্যাপের চেয়ে বড় হলেই বাংলা ব্যানার আসে:
   “অ্যাপের নতুন আপডেট এসেছে!” — **আপডেট ডাউনলোড করুন** বাটনে APK ডাউনলোড হয়ে
   ইনস্টল হয়, পুরনো অ্যাপ মোছা লাগে না।
3. Web/PWA-তে এই APK ব্যানার দেখানো হয় না। সমান বা পুরনো release-এর জন্য
   কখনো prompt আসে না।
4. সরাসরি লিংক: `https://github.com/mr09a/AN-NAHDA/releases/latest/download/An-Nahda-Madrasa.apk`

## সমস্যা হলে

- **Workflow fail: Missing required Android signing configuration** — log-এ
  লেখা নামের secret/variable বসান (উপরে ধাপ ৩)।
- **SIGNING FINGERPRINT MISMATCH** — Secrets-এর keystore আর
  `ANDROID_RELEASE_CERT_SHA256` variable একই key-এর নয়। কোনটি আসল স্থায়ী
  key তা নিশ্চিত হয়ে অন্যটি ঠিক করুন; তাড়াহুড়ো করে variable বদলে দিলে
  ব্যবহারকারীদের uninstall করতে হতে পারে।
- **ইনস্টল হচ্ছে না / package conflict** — ফোনে পুরনো অন্য-key-র অ্যাপ আছে;
  একবার uninstall করে নতুন APK ইনস্টল করুন (শুধু প্রথমবার)।
