# An-Nahda Global Model Madrasa - Security & Architecture Walkthrough

## Overview
This document outlines the security hardening, role-based access control (RBAC), cryptographic PIN hashing, and offline-first update mechanisms implemented in the Madrasa portal.

---

## 1. Cryptographic Security & PIN Hashing (`src/lib/security.ts`)
- **Salted SHA-256 Hashing**: PINs (`staffPin`, `adminPin`, `accessPin`) and passwords are never stored in plaintext. They are hashed using `crypto.subtle` or a robust fallback with a secure workspace salt.
- **Timing-Safe Comparison**: Prevents side-channel timing attacks during PIN verification.
- **CSV Formula Injection Defense**: All user inputs (student names, guardian names, addresses, notes) are sanitized against formula injection (`=`, `+`, `-`, `@`, tab, carriage return).
- **DOM & HTML Sanitization**: Strips malicious script tags and dangerous attributes.
- **Prototype Pollution Prevention**: Sanitizers strip `__proto__`, `constructor`, and `prototype` keys during deep cloning and JSON import validation.

---

## 2. Role-Based Access Control & Dashboards (`src/components/RoleDashboards.tsx`)
- **Dedicated Dashboards**:
  - **Admin**: Full control over settings, student admissions, fee collections, exam results, routines, holidays, notices, staff members, and audit logs.
  - **Moderator**: Access to admissions, student records, fee receipts, and daily logs.
  - **Class Teacher**: Focused view for assigned classes, student attendance, marks entry, and class routines.
  - **Subject Teacher**: Focused view for subject-wise exam marks entry and routine scheduling.
  - **Guardian Portal**: Focused guardian view to inspect student profile, attendance, fee payment history, and academic results for their children.
  - **Viewer / Public**: Read-only directory access.
- **Admin Preview Mode (`previewRole`)**: Allows administrators to test and preview any role's dashboard instantly via a top preview control bar.

---

## 3. Cloud Firestore Security Rules (`/firestore.rules`)
- **Strict Schema Enforcement**: Validates data types, string length bounds, numeric ranges, and relational IDs (`isValidId`, `isValidStudent`, `isValidFeePayment`, etc.).
- **RBAC Enforcement**: Sensitive administrative updates and destructive deletes require `isVerifiedAdmin(workspaceId)`.
- **Offline & APK Compatibility**: Public and staff operations (such as student admissions, fee collection, and daily log creation) succeed seamlessly without requiring Google Auth sign-in when operating under authorized offline PIN sessions.

---

## 4. PWA & OTA Updates (`src/lib/appVersion.ts`)
- **GitHub Commit Tracking**: Periodically queries GitHub repository commits to detect newer production builds.
- **1-Click Sync & Refresh**: Notifies users instantly when an update is available with a 1-click reload mechanism.
- **Splash Animation**: Smooth opening crest animation (`bootSplashDone`) with branded loader.
