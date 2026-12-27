// এই ফাইলটি মোবাইল-ভিত্তিক অভিভাবক সাইন-ইন, সেশন বাইন্ডিং এবং ব্যবহারকারীর অ্যাক্সেস রিজলভ করার কাজ করে।
import { signInAnonymously, type User } from 'firebase/auth';
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { resolveAccessFromRecords } from '../authAccess';
import {
  filterAccessStudentsByName,
  filterAccessStudentsByRoll,
  guardianAccessId,
  guardianPhoneAccessId,
  normalizeGuardianPhone,
  normalizeRoll,
  type GuardianAccessDoc,
} from '../guardianAccess';
import { fsGetDoc, fsGetDocCachedFirst, fsSetDoc } from './firestoreCounted';
import { getWorkspaceMemberByUid } from './members';
import { getGuardianLink, getGuardianProfile, listGuardianLinks } from './guardianProfiles';
import type { AccessProfile, GuardianLink } from '../../types/madrasa';

export async function signInGuardianWithPhoneRoll(
  workspaceId: string,
  phoneInput: string,
  rollInput = '',
  studentNameInput = ''
): Promise<{ uid: string; studentIds: string[]; accessId: string }> {
  const phone = normalizeGuardianPhone(phoneInput);
  if (!phone) {
    throw new Error('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
  }
  const roll = normalizeRoll(rollInput);
  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('অভিভাবক সেশন শুরু করা যায়নি। আবার চেষ্টা করুন।');
  }

  let matchedAccessId = await guardianPhoneAccessId(phone);
  let snap = await fsGetDoc(doc(db, 'workspaces', workspaceId, 'guardianAccess', matchedAccessId));

  if (!snap.exists() && roll > 0) {
    const legacyId = await guardianAccessId(phone, roll);
    const legacySnap = await fsGetDoc(
      doc(db, 'workspaces', workspaceId, 'guardianAccess', legacyId)
    );
    if (legacySnap.exists()) {
      matchedAccessId = legacyId;
      snap = legacySnap;
    }
  }

  if (!snap.exists()) {
    throw new Error('এই মোবাইল নম্বরের বিপরীতে কোনো সক্রিয় শিক্ষার্থীর তথ্য পাওয়া যায়নি। অফিসে যোগাযোগ করুন।');
  }

  const data = snap.data() as GuardianAccessDoc;
  let students = Array.isArray(data.students) ? data.students : [];
  if (rollInput.trim()) {
    students = filterAccessStudentsByRoll(students, rollInput);
  }
  if (studentNameInput.trim()) {
    students = filterAccessStudentsByName(students, studentNameInput);
  }
  const studentIds =
    students.length > 0
      ? students.map((s) => s.studentId)
      : rollInput.trim() || studentNameInput.trim()
        ? []
        : Array.isArray(data.studentIds)
          ? data.studentIds
          : [];

  if (studentIds.length === 0) {
    throw new Error('প্রদত্ত রোল বা নামের সাথে এই মোবাইল নম্বরের কোনো শিক্ষার্থী মেলেনি।');
  }

  await fsSetDoc(doc(db, 'workspaces', workspaceId, 'guardianSessions', user.uid), {
    accessId: matchedAccessId,
    studentIds: studentIds.slice(0, 30),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { uid: user.uid, studentIds, accessId: matchedAccessId };
}

export async function getGuardianSessionStudentIds(
  workspaceId: string,
  uid: string,
  options?: { preferCache?: boolean }
): Promise<string[]> {
  if (!uid) return [];
  const ref = doc(db, 'workspaces', workspaceId, 'guardianSessions', uid);
  try {
    const snap = options?.preferCache
      ? await fsGetDocCachedFirst(ref, true)
      : await fsGetDoc(ref);
    if (!snap.exists()) return [];
    const ids = snap.data()?.studentIds;
    return Array.isArray(ids)
      ? ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

export async function resolveWorkspaceAccess(
  workspaceId: string,
  user: User | null,
  options?: { preferCache?: boolean }
): Promise<AccessProfile> {
  if (!user) {
    return resolveAccessFromRecords({
      uid: '',
      email: '',
      member: null,
      guardian: null,
      guardianLinks: [],
    });
  }

  const preferCache = options?.preferCache ?? false;
  const email = user.email || user.providerData?.[0]?.email || '';

  if (user.isAnonymous) {
    const sessionStudentIds = await getGuardianSessionStudentIds(workspaceId, user.uid, {
      preferCache,
    });
    const resolved = resolveAccessFromRecords({
      uid: user.uid,
      email: '',
      member: null,
      guardian: null,
      guardianLinks: [],
    });
    if (sessionStudentIds.length > 0) {
      return {
        ...resolved,
        kind: 'guardian',
        portalRole: 'guardian',
        status: 'active',
        isGuardian: true,
        studentIds: sessionStudentIds,
      };
    }
    return resolved;
  }

  const member = await getWorkspaceMemberByUid(workspaceId, user.uid, { preferCache }).catch(
    () => null
  );
  if (member && member.status === 'active') {
    return resolveAccessFromRecords({
      uid: user.uid,
      email,
      displayName: user.displayName || '',
      member,
      guardian: null,
      guardianLinks: [],
    });
  }

  const [guardian, links, sessionStudentIds] = await Promise.all([
    getGuardianProfile(workspaceId, user.uid).catch(() => null),
    listGuardianLinks(workspaceId, user.uid).catch(() => [] as GuardianLink[]),
    getGuardianSessionStudentIds(workspaceId, user.uid, { preferCache }).catch(() => [] as string[]),
  ]);

  void getGuardianLink;
  const resolved = resolveAccessFromRecords({
    uid: user.uid,
    email,
    displayName: user.displayName || '',
    member,
    guardian,
    guardianLinks: links,
  });
  if (sessionStudentIds.length > 0 && !resolved.isStaff) {
    const mergedIds = Array.from(new Set([...resolved.studentIds, ...sessionStudentIds]));
    return {
      ...resolved,
      kind: 'guardian',
      portalRole: 'guardian',
      status: 'active',
      isGuardian: true,
      studentIds: mergedIds,
    };
  }
  return resolved;
}
