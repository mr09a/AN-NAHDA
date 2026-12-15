# Phase 1: Auth ও Firestore Rules migration

এই নথি `feature/auth-rules-security` branch-এর জন্য। এটি production-এ deploy করার নির্দেশ নয়। Production Rules, ডেটা migration বা APK release-এর আগে staging-এ পরীক্ষা এবং আলাদা অনুমোদন লাগবে।

## নতুন পরিচয় মডেল

- Firebase Auth-এর বর্তমান user-ই পরিচয়ের একমাত্র উৎস।
- Browser storage-এ role, verified email, guardian phone বা verification value রাখা হবে না।
- Staff: Google অথবা email/password। প্রত্যেকের আলাদা account।
- Guardian: email/password account; অফিস অনুমোদন দিলে তবেই সন্তানের তথ্য দেখা যাবে।
- Viewer: login ছাড়া শুধু class fee structure, routine, holiday এবং `audience = all` notice।

## Firestore কাঠামো

```text
workspaces/{workspaceId}
  members/{authUid}
    uid, email, displayName, role, assignedClassIds, status, createdAt, updatedAt
  guardians/{authUid}
    uid, email, phone, displayName, status, createdAt, updatedAt
  guardianLinks/{guardianUid}_{studentId}
    guardianUid, studentId, relation, status, approvedBy, approvedAt, createdAt, updatedAt
  studentDirectory/{studentId}
    studentId, admissionNo, classRoll, studentType, nameBn, nameEn,
    classId, section, admissionDate, submittedDocIds, docStatus, updatedAt
```

- `members` document ID অবশ্যই Firebase Auth UID হবে।
- Email শুধু যোগাযোগের তথ্য; permission email দিয়ে নির্ধারিত হবে না।
- Guardian link-এর deterministic ID ব্যবহার করা হয়, যাতে Rules একটি নির্দিষ্ট document পরীক্ষা করে সিদ্ধান্ত নিতে পারে।
- Sibling/family auto-match guardian access দেবে না। অফিসকে প্রতিটি link অনুমোদন করতে হবে।

## শিক্ষকের access নীতি

মাদ্রাসার সক্রিয় শিক্ষক শুধু নিজের নির্ধারিত শ্রেণিতে সীমাবদ্ধ থাকবেন না।

শিক্ষক **দেখতে** পারবেন:

- সব শ্রেণি ও শ্রেণির মৌলিক তথ্য
- সব শিক্ষকের routine / কে এখন কোন শ্রেণিতে আছেন
- সব শ্রেণির শিক্ষার্থীর মৌলিক তালিকা (নাম, শ্রেণি, রোল, ভর্তি নম্বর, ডকুমেন্ট অবস্থা)
- সব শ্রেণির exam subject ও result
- holidays এবং সব audience-এর notices

শিক্ষক **বদলাতে** পারবেন শুধু:

- নিজের `assignedClassIds`-এর exam subject/result/marks

শিক্ষক পারবেন না:

- অন্য শিক্ষকের result, routine বা student record বদলাতে/delete করতে
- fee collect/edit/delete করতে বা বিস্তারিত payment/dues দেখতে
- member/role/settings/backup/restore পরিচালনা করতে
- guardian phone, address, birth registration, parents, notes বা sibling/fee তথ্য দেখতে

Firestore Rules একটি document-এর ভেতরের আলাদা field লুকাতে পারে না। তাই শিক্ষক full `students` document পড়েন না; তিনি আলাদা `studentDirectory` পড়েন। Office staff student তৈরি/হালনাগাদ/promotion/document toggle/restore করার সময় একই batch-এ directory হালনাগাদ করে। পুরোনো শিক্ষার্থীদের জন্য rollout-এর আগে admin Settings থেকে “শিক্ষকদের নিরাপদ শিক্ষার্থী তালিকা” তৈরি/হালনাগাদ চালাবেন। Suspended শিক্ষক কোনো private তথ্য পাবেন না।

Dashboard-এ “আমার ক্লাস” আগে থাকবে, কিন্তু “সব ক্লাস / সব শিক্ষকের রুটিন” দেখার পথ থাকবে।

## প্রথম admin bootstrap

নতুন staging workspace-এর ক্ষেত্রে:

1. Firebase Auth-এ প্রথম admin account তৈরি করুন এবং email verify করুন।
2. Workspace document-এর `ownerId` ওই admin-এর Auth UID দিয়ে তৈরি করুন।
3. একই UID দিয়ে `members/{uid}` document-এ `role: admin`, `status: active` তৈরি করুন।
4. অন্য staff account তৈরি হলে admin Settings থেকে তাদের UID, role ও assigned class যোগ করবেন।

বিদ্যমান production workspace-এ প্রথম admin তাঁর verified `ownerEmail` অ্যাকাউন্ট দিয়ে login করবেন। App স্বয়ংক্রিয়ভাবে `ownerId` তাঁর Auth UID-তে claim করে নিজের active admin member record তৈরি/ঠিক করবে; অন্য কেউ বা unverified email এই claim করতে পারবে না। এরপর admin Settings থেকে শিক্ষকদের নিরাপদ শিক্ষার্থী তালিকা (studentDirectory) backfill চালাবেন এবং প্রতিটি staff-কে invite/UID member record দেবেন। পুরোনো record migration শেষ না হওয়া পর্যন্ত মুছবেন না।

## Staff invite পদ্ধতি

1. Staff নিজে Google বা email/password account তৈরি করবেন।
2. Admin তার UID, email, নাম, role ও assigned class Settings-এ যোগ করবেন।
3. `status: active` না হলে private ডেটা পাওয়া যাবে না।
4. Staff চলে গেলে record মুছে না ফেলে `status: suspended` করুন।

Admin অন্যের password তৈরি বা জানবেন না। Password reset Firebase Auth-এর reset email দিয়ে হবে।

## Guardian invite ও অনুমোদন

1. Guardian নিজে email/password account তৈরি করবেন।
2. Guardian profile-এ নাম ও মোবাইল সংরক্ষিত হবে।
3. অফিস শিক্ষার্থী যাচাই করে guardian UID ও student ID দিয়ে link তৈরি/অনুমোদন করবে।
4. `status: approved` link ছাড়া guardian কোনো student, fee বা result পড়তে পারবেন না।
5. ভুল link হলে `status: revoked` করুন।

Phone OTP এই phase-এ চালু করা হয়নি, কারণ Firebase plan, খরচ, quota ও abuse protection আগে যাচাই করতে হবে।

## Production rollout-এর আগে checklist

- [x] Local emulator-এ demo test data তৈরি (staging project আলাদা সিদ্ধান্ত)
- [x] Admin, moderator, teacher, guardian ও viewer emulator test account
- [x] দুটি পরিবার দিয়ে guardian isolation emulator test
- [x] দুটি class দিয়ে teacher emulator test: অন্য class-এর routine/student/result দেখা যায়, কিন্তু অন্য class-এর marks বদলানো যায় না
- [x] Teacher full student record, guardian phone/address/birth registration বা feePayments পড়তে পারেন না—emulator test
- [x] Admin studentDirectory backfill-এর Rules পথ emulator test-এ যাচাই (production-এ admin-কে একবার চালাতে হবে)
- [x] Suspended teacher private তথ্য পান না—emulator test
- [x] Moderator নিজেকে admin করতে পারে না—emulator test
- [x] Login ছাড়া private collection পড়া যায় না—emulator test
- [ ] পুরোনো browser storage দিয়ে role পাওয়া যায় না—test
- [ ] Production backup ও rollback Rules সংরক্ষণ
- [x] Verified ownerEmail দিয়ে legacy owner claim ও admin member তৈরির emulator test
- [ ] Production owner/admin-এর আসল verified email `ownerEmail`-এর সঙ্গে মিলছে কিনা যাচাই
- [ ] Maintenance window ও staff নির্দেশনা
- [ ] আলাদা production অনুমোদন

## Rollback

সমস্যা হলে নতুন code deploy বন্ধ করে আগের code ও সংরক্ষিত Rules-এ ফিরতে হবে। Migration-এর সময় পুরোনো member/student/fee record মুছবেন না, যাতে তুলনা ও rollback সম্ভব থাকে। PIN-ভিত্তিক পুরোনো login নিরাপত্তার কারণে স্থায়ী rollback পথ হিসেবে রাখা যাবে না; জরুরি অবস্থায় admin Firebase Console থেকে access ঠিক করবেন।

## নিরাপদ emulator test

Production Firebase ব্যবহার না করে local Auth + Firestore emulator-এ প্রকৃত
allow/deny পরীক্ষা চালানো যায়। এতে শুধু `demo-an-nahda` project ID ও ডেমো
account/data ব্যবহার হয়; Firebase login বা deploy হয় না।

প্রয়োজন:

- Node/Bun
- Java 21 বা নতুন version (`JAVA_HOME` set থাকলে script সেটি ব্যবহার করবে;
  repo-র পাশে `.tools/jre25` বা `.tools/jre` থাকলেও script খুঁজে নেবে)

চালান:

```bash
bun install
bun run test:emulator
```

শুধু emulator চালু রাখতে:

```bash
bun run emulators:start
```

Test-এ admin, moderator, active/suspended teacher, approved/pending guardian,
staff invitee ও signed-out viewer-এর মোট ৫৩টি allow/deny permission যাচাই করা
হয়। Emulator বন্ধ হলে ডেমো data থাকে না।

## শিক্ষার্থীর বছরভিত্তিক ইতিহাস

`enrollmentHistory/{historyId}`-তে প্রতি শিক্ষাবর্ষের class, section, roll,
student type, status, start/end date, previous enrollment, changedByUid ও
reason থাকে। Record immutable: promotion/repeat/transfer/dropout/graduation/
archive/restore-এ পুরোনো record বদলানো বা মোছা হয় না, নতুন record তৈরি হয়।
Student hard-delete বন্ধ; archive/restore শুধু admin করতে পারবেন। Teacher
basic history দেখতে পারবেন, guardian শুধু অনুমোদিত নিজের সন্তানের history
দেখবেন। Production rollout-এর পর admin Settings থেকে একবার
“তালিকা ও ইতিহাস তৈরি করুন” চালাবেন; deterministic ID থাকায় বারবার
চালালেও duplicate history হবে না।
