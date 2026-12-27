// এই ফাইলটি অভিভাবক অ্যাকাউন্ট তৈরি, রেজিস্ট্রেশন ও ফোন-ভিত্তিক guardianAccess ইনডেক্সের ডিফ-সিঙ্ক ও পুনর্গঠনের কাজ করে।
import { initializeApp, deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut, updateProfile } from 'firebase/auth';
import { collection, doc, getDocsFromCache, limit, query } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildGuardianAccessDocs,
  extractGuardianPhones,
  guardianAccessId,
  guardianPhoneAccessId,
  normalizeRoll,
  type GuardianAccessDoc,
} from '../guardianAccess';
import { normalizeEmail } from '../authAccess';
import { fsGetDocs, fsWriteBatch, recordUsageWrites, sanitizeText } from './firestoreCounted';
import { saveGuardianProfile, createGuardianLink } from './guardianProfiles';
import type { StudentAdmission } from '../../types/madrasa';

export function guardianAccessContentSignature(docData: {
  studentIds?: string[];
  students?: Array<{ id?: string; studentId?: string; nameBn?: string; nameEn?: string; classId?: string; classRoll?: number }>;
  status?: string;
}): string {
  const ids = [...(docData.studentIds || [])].sort();
  const rows = [...(docData.students || [])]
    .map((s) => `${s.studentId || s.id || ''}|${s.nameBn || ''}|${s.nameEn || ''}|${s.classId || ''}|${s.classRoll ?? 0}`)
    .sort();
  return JSON.stringify({ status: docData.status || 'active', ids, rows });
}

export async function syncGuardianAccessForAffectedStudents(
  workspaceId: string,
  affectedPhones: string[],
  affectedLegacyIds: string[],
  allStudents?: StudentAdmission[]
): Promise<number> {
  const phones = Array.from(new Set(affectedPhones.filter(Boolean)));
  const targetIds = new Set<string>(affectedLegacyIds.filter(Boolean));
  for (const phone of phones) {
    targetIds.add(await guardianPhoneAccessId(phone));
  }
  if (targetIds.size === 0) return 0;

  let sourceStudents = allStudents;
  if (!sourceStudents) {
    try {
      const cached = await getDocsFromCache(
        query(collection(db, 'workspaces', workspaceId, 'students'), limit(1000))
      );
      sourceStudents = cached.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<StudentAdmission, 'id'>) }) as StudentAdmission
      );
    } catch {
      const snap = await fsGetDocs(
        query(collection(db, 'workspaces', workspaceId, 'students'), limit(1000))
      );
      sourceStudents = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<StudentAdmission, 'id'>) }) as StudentAdmission
      );
    }
  }

  // Ensure legacy phone+roll IDs for affected students are included.
  for (const s of sourceStudents) {
    const sPhones = [
      ...extractGuardianPhones(s.guardianPhone || ''),
      ...extractGuardianPhones(s.guardianPhone2 || ''),
    ];
    if (!sPhones.some((p) => phones.includes(p))) continue;
    const roll = normalizeRoll(s.classRoll ?? 0);
    if (roll > 0) {
      for (const p of sPhones) {
        targetIds.add(await guardianAccessId(p, roll));
      }
    }
  }

  const desiredDocs = await buildGuardianAccessDocs(sourceStudents);
  const batch = fsWriteBatch(db);
  let writes = 0;
  for (const id of targetIds) {
    const ref = doc(db, 'workspaces', workspaceId, 'guardianAccess', id);
    const next: GuardianAccessDoc | undefined = desiredDocs.get(id);
    if (next) {
      batch.set(ref, next);
      writes += 1;
    } else {
      batch.delete(ref);
      writes += 1;
    }
  }
  if (writes > 0) {
    await batch.commit();
    recordUsageWrites(writes);
  }
  return writes;
}

export async function createGuardianAccountWithProfile(
  workspaceId: string,
  input: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    studentIds?: string[];
    approvedBy?: string;
  }
): Promise<{ uid: string; email: string }> {
  const email = normalizeEmail(input.email);
  const displayName = sanitizeText(input.displayName, 120) || 'অভিভাবক';
  if (!email || !input.password || input.password.length < 6) {
    throw new Error('সঠিক ইমেইল ও অন্তত ৬ অক্ষরের পাসওয়ার্ড দিন।');
  }
  const tempApp = initializeApp(firebaseConfig, `guardian-create-${Date.now()}`);
  const tempAuth = getAuth(tempApp);
  try {
    const cred = await createUserWithEmailAndPassword(tempAuth, email, input.password);
    await updateProfile(cred.user, { displayName }).catch(() => undefined);
    const uid = cred.user.uid;
    await saveGuardianProfile(workspaceId, {
      uid,
      displayName,
      phone: input.phone || '',
      email,
      status: 'active',
    });
    for (const studentId of input.studentIds || []) {
      await createGuardianLink(workspaceId, uid, studentId, 'অভিভাবক', input.approvedBy || '');
    }
    return { uid, email };
  } finally {
    await signOut(tempAuth).catch(() => undefined);
    await deleteApp(tempApp).catch(() => undefined);
  }
}

export async function registerGuardianAccount(
  workspaceId: string,
  uid: string,
  input: {
    displayName: string;
    phone?: string;
    email?: string;
  }
): Promise<void> {
  await saveGuardianProfile(workspaceId, {
    uid,
    displayName: input.displayName,
    phone: input.phone || '',
    email: input.email || '',
    status: 'active',
  });
}

export async function rebuildGuardianAccess(
  workspaceId: string,
  preloadedStudents?: StudentAdmission[]
): Promise<number> {
  const path = `workspaces/${workspaceId}/guardianAccess`;
  try {
    let sourceStudents: StudentAdmission[] = preloadedStudents || [];
    if (sourceStudents.length === 0) {
      const snap = await fsGetDocs(
        query(collection(db, 'workspaces', workspaceId, 'students'), limit(1000))
      );
      sourceStudents = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<StudentAdmission, 'id'>) }) as StudentAdmission
      );
    }
    const desiredDocs = await buildGuardianAccessDocs(sourceStudents);
    const existingSnap = await fsGetDocs(query(collection(db, path), limit(2000))).catch(() => null);
    const existingMap = new Map<string, string>();
    if (existingSnap) {
      for (const d of existingSnap.docs) {
        existingMap.set(d.id, guardianAccessContentSignature(d.data() as GuardianAccessDoc));
      }
    }

    const ops: Array<{ type: 'set' | 'delete'; id: string; data?: Record<string, unknown> }> = [];
    for (const [id, data] of desiredDocs.entries()) {
      const prevSig = existingMap.get(id);
      const nextSig = guardianAccessContentSignature(data);
      existingMap.delete(id);
      if (prevSig === nextSig) continue;
      ops.push({ type: 'set', id, data: data as unknown as Record<string, unknown> });
    }
    for (const staleId of existingMap.keys()) {
      ops.push({ type: 'delete', id: staleId });
    }

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = fsWriteBatch(db);
      const slice = ops.slice(i, i + CHUNK);
      for (const op of slice) {
        const ref = doc(db, 'workspaces', workspaceId, 'guardianAccess', op.id);
        if (op.type === 'set' && op.data) {
          batch.set(ref, op.data);
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
      recordUsageWrites(slice.length);
    }
    return desiredDocs.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}
