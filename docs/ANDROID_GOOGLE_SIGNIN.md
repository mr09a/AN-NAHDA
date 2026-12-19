# Android অ্যাপে Google লগইন — সেটআপ ও যাচাই

## কীভাবে কাজ করে

- **Web (GitHub Pages):** আগের মতোই Firebase `signInWithPopup` (ব্লক হলে redirect)।
- **Android APK:** WebView-এর ভেতরে Google OAuth popup/redirect Google নিজেই
  ব্লক করে, তাই APK-তে বান্ডল করা native প্লাগইন
  `plugins/annahda-google-auth` আসল Android Google অ্যাকাউন্ট পিকার খোলে,
  Google ID token ফেরত দেয়, আর অ্যাপ `signInWithCredential` দিয়ে Firebase-এ
  লগইন করে। এরপর role resolve ওয়েবের মতোই একই পথে হয় (member record
  claim / access request)।
- Native Firebase SDK বা `google-services.json` লাগে না। Web OAuth client ID
  প্লাগইনের `strings.xml`-এ আছে (`firebase-applet-config.json`-এর
  `oAuthClientId`, পাবলিক আইডি, secret নয়)।
- সব ফ্রি; Blaze/পেইড কিছু চালু করার দরকার নেই। Firebase প্রজেক্ট/ডাটাবেস
  migrate বা rename করা হয়নি।

## একবারের Console সেটআপ (বাকি থাকলে Google লগইন চালু হবে না)

Google লগইন APK-তে কাজ করতে Firebase Console-এ Android অ্যাপটা রেজিস্টার
করতে হবে, নাহলে Google `DEVELOPER_ERROR` দেবে আর অ্যাপে "সেটআপ শেষ হয়নি"
বার্তা দেখাবে (ইমেইল-পাসওয়ার্ড তখনো চলবে):

1. Firebase Console → প্রজেক্ট `articulate-script-4g33w` → Project settings →
   Your apps → **Add app → Android**।
2. Package name: `com.annahda.madrasa.portal` (হুবহু, বদলানো যাবে না)।
3. **SHA-1 ও SHA-256** fingerprint যোগ করুন — permanent release key-এর
   fingerprint। SHA-256 জানা আছে:
   `A0:1B:40:55:6B:44:AF:75:5F:7A:85:0C:4D:A6:15:47:6E:42:5C:AF:E5:4B:D1:9C:8B:E7:17:7A:00:3C:69:C1`
   SHA-1 পাওয়া যাবে GitHub Actions-এর APK বিল্ড লগে (keytool আউটপুটে
   `SHA1:` লাইন) অথবা release keystore থেকে `keytool -list -v` চালিয়ে।
   Fingerprint পাবলিক তথ্য, secret নয়।
4. `google-services.json` ডাউনলোড করার দরকার নেই এই পদ্ধতিতে; Console-এ
   Android অ্যাপ + fingerprint যোগ করলেই Google Android OAuth client তৈরি
   করে দেয়।
5. Authentication → Sign-in method → **Google** চালু আছে কিনা দেখুন
   (ওয়েবে চলছে মানে চালু আছে)।

সেটআপ শেষ হলে নতুন APK বিল্ড লাগবে না — একই APK-তেই Google লগইন কাজ
করতে শুরু করবে (Android OAuth client সার্ভার-সাইডে তৈরি হয়)। তবে
Console-এ দেখানো **Web client ID** যদি `strings.xml`-এর মানের থেকে আলাদা
হয়, তাহলে ওই মান বসিয়ে নতুন APK বিল্ড করতে হবে।

## যাচাইয়ের পরিকল্পনা (role fallback = ব্যর্থ)

1. নতুন APK ইনস্টল করে "অফিস / শিক্ষক" ট্যাবে **Google দিয়ে প্রবেশ করুন**
   চাপুন → Android অ্যাকাউন্ট পিকার আসবে।
2. Admin ইমেইল (804/806) বাছুন → সরাসরি **Admin প্যানেল** খুলতে হবে।
   "সাধারণ ব্যবহারকারী" বা "অনুমতি চালু হয়নি" দেখালে সেটা ব্যর্থ — তখন
   member record-এর ইমেইল/uid মিলিয়ে দেখতে হবে, আবার চেষ্টা নয়।
3. শিক্ষক ইমেইলে ঢুকে শিক্ষক ড্যাশবোর্ড, অ্যাকাউন্ট্যান্ট ইমেইলে হিসাবের
   ড্যাশবোর্ড খোলে কিনা দেখুন; টাকা/রেজাল্টের নিষেধাজ্ঞা আগের মতোই থাকবে।
4. লগআউট করে আবার Google চাপুন → অ্যাকাউন্ট পিকার আবার আসতে হবে
   (আগের অ্যাকাউন্ট নিজে নিজে ঢুকে যাবে না)।
5. অভিভাবক লগইন মোবাইল + রোল দিয়েই চলবে, Google লাগবে না।

## Web Chrome-এ "400 malformed" ত্রুটি (অন্য ফোনে দেখা গেছে)

- লক্ষণ: অন্য ফোনের Chrome-এ `accounts.google.com/signin/...` পেজে
  "400. That's an error. The server cannot process the request because it
  is malformed. It should not be retried."
- কারণ: মোবাইল Chrome-এ Firebase popup ব্লক হলে পুরনো কোড
  `signInWithRedirect` দিয়ে firebaseapp.com auth handler হয়ে Google-এ
  পাঠাতো; সেই redirect অনুরোধটাই malformed হয়ে Google 400 দিত। পুরনো
  APK-র WebView থেকেও একই ভাঙা পথে যাওয়া যেত।
- ঠিক করা হয়েছে: redirect fallback পুরোপুরি সরানো হয়েছে। Web-এ popup
  ব্লক হলে এখন Google Identity Services একই পেজে অ্যাকাউন্ট বাছাই করে
  token দেয়, Firebase `signInWithCredential` দিয়ে লগইন হয়। Android
  APK-তে native অ্যাকাউন্ট পিকার, Chrome-এ যাওয়াই লাগে না।
- একবারের সেটআপ (ফ্রি): Google Cloud Console → APIs & Services →
  Credentials → Web OAuth client (`oAuthClientId`) → Authorized
  JavaScript origins-এ `https://mr09a.github.io` যোগ করতে হবে, নাহলে
  GIS origin ত্রুটি দেবে আর অ্যাপে "সেটআপ শেষ হয়নি" বার্তা দেখাবে।
  Firebase Console → Authentication → Settings → Authorized domains-এ
  `mr09a.github.io` আগেই যোগ করা আছে (popup পথের জন্য)।
- যাচাই: (১) অন্য ফোনের Chrome-এ https://mr09a.github.io/AN-NAHDA/
  খুলে Google দিয়ে প্রবেশ — 400 পেজ আসবে না, সরাসরি প্যানেল খুলবে;
  (২) নতুন APK-তে Google চাপলে Android অ্যাকাউন্ট পিকার আসবে, Chrome
  খুলবে না। দুই ক্ষেত্রেই Admin ইমেইলে Admin প্যানেল না খুলে সাধারণ
  ব্যবহারকারী দেখালে সেটা ব্যর্থ ধরে member record মিলিয়ে দেখতে হবে।
  পুরনো ভাঙা পথে আবার retry করতে বলা যাবে না।

<!-- redeploy: Pages deployment failed transiently on 2026-12-19, retry -->
