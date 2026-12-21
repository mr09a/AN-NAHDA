# Guardian messages & report cards — rollout notes

## What changed

- **Guardian messages** (`guardianMessages`, `guardianMessageReads`):
  one immutable message document per recipient student, so Firestore Rules
  can prove a guardian reads only their linked child's copy. Office
  (admin/moderator) can send to all guardians, one class, or one student;
  teachers only to students in assigned classes and never `dues` messages
  (teachers have no fee access). Types: notice / dues / result / general.
  Dues and result compose buttons personalise each copy (own amount / own
  published result only) and skip students without dues or a published
  result. Read state is a per-guardian receipt document. In-app inbox,
  unread badge and banner only — no paid push or server.
- **Report cards** (`examResults`): results now carry
  `term` (`first` | `second` | `annual`) and the document id is
  `${examYear}_${term}_${studentId}`, fixing the old
  `${examYear}_${studentId}` id that let one term overwrite another.
  New marks start unpublished; publishing a class/term stamps
  `published`, `averagePercent` and `meritPosition`. Guardians may read
  only their linked child's **published** report (Rules-enforced; the app
  queries `studentId == child AND published == true`). Bengali printable
  report card (subject marks, total, average, GPA, grade, merit,
  pass/fail) and a printable merit list with class/term/year filters.

## Production rollout (order matters)

1. Deploy the updated `firestore.rules` **and** the new app build close
   together. New app + old Rules: messages are denied (inbox empty, sends
   fail). New Rules + old app: a guardian result list without the
   `published` filter is denied when an unpublished/legacy result exists.
2. After both are live, an office account opens **পরীক্ষা ও রেজাল্ট** and
   taps **“পুরনো রেজাল্ট আপডেট করুন”** once if the amber banner shows.
   This copies legacy results to term-scoped ids with `published: true`
   (they were guardian-visible before). Nothing is deleted; legacy
   documents remain and are shadowed by the copies.
3. For each class/term with new marks, tap **“ফলাফল প্রকাশ করুন”** so
   guardians can see report cards and merit positions.

No new composite indexes are required (equality filters only). Sending to
all guardians writes one document per student, which counts against the
free Firestore daily write quota — fine at madrasa scale on the no-cost
Starter plan, but avoid repeated whole-school sends in one day.

## Official marksheet print (2026-12-21)

The detailed marksheet (individual / whole class / all classes) prints as
an official A4 sheet per student. A subject with no entered mark prints as
"নম্বর নেই" and the sheet is marked অসম্পূর্ণ — never as 0/Fail — and
GPA/merit stay blank until every subject is entered.
