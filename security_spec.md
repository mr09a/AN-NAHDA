# Security Specification — An-Nahda Madrasa Admission & Document Tracker

## 1. Data Invariants

1. Every workspace document MUST belong to an authenticated, email-verified user (`ownerId == request.auth.uid`), with `staffEmails` capped at 10 entries.
2. Only the workspace owner or a verified email explicitly listed in `staffEmails` (or the bootstrapped administrator) can read or modify workspace subcollections (`classes`, `documentTypes`, `students`).
3. Every `StudentAdmission` document MUST reference an existing `AcademicClass` document within the same workspace via `classId`.
4. All document IDs (`workspaceId`, `classId`, `docId`, `studentId`) MUST match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
5. All `createdAt` and `updatedAt` timestamps MUST equal `request.time`, and `createdAt`, `ownerId`, and `createdBy` are immutable after creation.
6. No client write may include unlisted "ghost" fields; strict `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)` guards apply to every write.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Read/List**: Anonymous or signed-out request attempting `list` on `/workspaces` or `/workspaces/ws1/students` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Request with `email: "aaalamin804@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Workspace Snooping**: Verified user B attempting `get` or `list` on User A's workspace where User B is not `ownerId` and not in `staffEmails` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Creating or updating a student record with an extra field `{ isApproved: true }` -> `PERMISSION_DENIED`.
5. **Owner Identity Spoofing**: Creating a workspace with `ownerId: "victim-uid"` different from `request.auth.uid` -> `PERMISSION_DENIED`.
6. **Immutable Field Tampering**: Updating a student record to change `createdBy` or `createdAt` -> `PERMISSION_DENIED`.
7. **Orphaned Student Record**: Creating a student with `classId: "nonexistent-class"` where `/classes/nonexistent-class` does not exist -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating a document with a 300-character or slash-containing ID -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Submitting `notes` with 2,000 characters (exceeding `maxLength: 500`) -> `PERMISSION_DENIED`.
10. **Unbounded Array Injection**: Submitting `staffEmails` with 15 items (exceeding `<= 10`) or `submittedDocIds` with 50 items (exceeding `<= 40`) -> `PERMISSION_DENIED`.
11. **Value Type Poisoning**: Updating `docStatus` to `"invalid_status"` or setting `submittedDocIds[0]` to a number `123` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating or updating a student record with a backdated `createdAt` or `updatedAt` != `request.time` -> `PERMISSION_DENIED`.
