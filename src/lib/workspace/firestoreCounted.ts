// এই ফাইলটি রিড/রাইট গণনাসহ Firestore র‍্যাপার, টেক্সট স্যানিটাইজেশন, আইডি জেনারেটর এবং ডিফল্ট ওয়ার্কস্পেস আইডি সরবরাহ করে।
import {
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  runTransaction,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch as fsWriteBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
  type SetOptions,
  type Transaction,
  type WithFieldValue,
  type DocumentData,
  type UpdateData,
  type Firestore,
} from 'firebase/firestore';
import { recordUsageReads, recordUsageWrites } from '../usageLog';
import { emailToInviteId } from '../authAccess';

export { recordUsageReads, recordUsageWrites };

export const DEFAULT_WORKSPACE_ID = 'madrasa-annahda-global';

export function sanitizeText(value: unknown, maxLen = 256): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function generateCleanId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.slice(0, 128);
}

export function emailToMemberId(email: string): string {
  return emailToInviteId(email);
}

export async function fsGetDoc<T = DocumentData>(ref: DocumentReference<T>): Promise<DocumentSnapshot<T>> {
  const snap = await getDoc(ref);
  recordUsageReads(1);
  return snap;
}

export async function fsGetDocCachedFirst<T = DocumentData>(
  ref: DocumentReference<T>,
  preferCache = true
): Promise<DocumentSnapshot<T>> {
  if (preferCache) {
    try {
      const cached = await getDocFromCache(ref);
      if (cached.exists()) return cached;
    } catch {
      // Cache miss — fall back to server.
    }
  }
  return fsGetDoc(ref);
}

export async function fsGetDocs<T = DocumentData>(q: Query<T>): Promise<QuerySnapshot<T>> {
  const snap = await getDocs(q);
  recordUsageReads(Math.max(1, snap.size));
  return snap;
}

export async function fsGetDocsCachedFirst<T = DocumentData>(
  q: Query<T>,
  preferCache = true
): Promise<QuerySnapshot<T>> {
  if (preferCache) {
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) return cached;
    } catch {
      // Cache miss — fall back to server.
    }
  }
  return fsGetDocs(q);
}

export async function fsSetDoc<T extends DocumentData>(
  ref: DocumentReference<T>,
  data: WithFieldValue<T>,
  options?: SetOptions
): Promise<void> {
  if (options) {
    await setDoc(ref, data, options);
  } else {
    await setDoc(ref, data);
  }
  recordUsageWrites(1);
}

export async function fsUpdateDoc<T extends DocumentData>(
  ref: DocumentReference<T>,
  data: UpdateData<T>
): Promise<void> {
  await updateDoc(ref, data);
  recordUsageWrites(1);
}

export async function fsDeleteDoc<T = DocumentData>(ref: DocumentReference<T>): Promise<void> {
  await deleteDoc(ref);
  recordUsageWrites(1);
}

export async function fsRunTransaction<T>(
  firestoreDb: Firestore,
  updateFn: (tx: Transaction) => Promise<T>
): Promise<T> {
  return runTransaction(firestoreDb, updateFn);
}

export { fsWriteBatch };
