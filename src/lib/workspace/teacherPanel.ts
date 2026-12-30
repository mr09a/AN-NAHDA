// এই ফাইলটি টিচার প্যানেলের স্থায়ী ও সম্পাদনাযোগ্য শিক্ষক তালিকা (teacherProfiles) এবং গোল মিটিং নোট (meetingNotes) ফায়ারস্টোরে পরিচালনা করে।
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  fsDeleteDoc,
  fsGetDocs,
  fsSetDoc,
  fsUpdateDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  MeetingNote,
  MeetingNoteCategory,
  MeetingNotePayload,
  MeetingNoteStatus,
  TeacherProfile,
  TeacherProfilePayload,
} from '../../types/madrasa';

export const DEFAULT_TEACHER_PROFILES: Array<Omit<TeacherProfile, 'updatedBy' | 'updatedAt'>> = [
  { id: 'tpl_shahiduzzaman', name: 'মোঃ শহিদুজ্জামান', duty: 'পরিচালক ও প্রধান শিক্ষক', order: 1, active: true },
  { id: 'tpl_nilufa', name: 'নীলুফা', duty: 'প্লে শ্রেণী শিক্ষক', assignedClassLabel: 'প্লে', order: 2, active: true },
  { id: 'tpl_rezaul', name: 'রেজাউল করিম', duty: 'নার্সারি শ্রেণী শিক্ষক · আরবি', assignedClassLabel: 'নার্সারি', order: 3, active: true },
  { id: 'tpl_umme_habiba', name: 'উম্মে হাবিবা', duty: '১ম শ্রেণী শিক্ষক', assignedClassLabel: '১ম শ্রেণি', order: 4, active: true },
  { id: 'tpl_sabbir', name: 'ছাব্বির ইসলাম', duty: '২য় শ্রেণী শিক্ষক', assignedClassLabel: '২য় শ্রেণি', order: 5, active: true },
  { id: 'tpl_zerin', name: 'জেরিন', duty: '৩য় শ্রেণী শিক্ষক', assignedClassLabel: '৩য় শ্রেণি', order: 6, active: true },
  { id: 'tpl_moktar', name: 'মোক্তার ইসলাম', duty: '৪র্থ শ্রেণী শিক্ষক', assignedClassLabel: '৪র্থ শ্রেণি', order: 7, active: true },
  { id: 'tpl_sekendar', name: 'সেকেন্দার আলী', duty: '৫ম শ্রেণী শিক্ষক', assignedClassLabel: '৫ম শ্রেণি', order: 8, active: true },
  { id: 'tpl_al_amin', name: 'আল আমিন', duty: '৬ষ্ঠ শ্রেণী শিক্ষক', assignedClassLabel: '৬ষ্ঠ শ্রেণি', order: 9, active: true },
  { id: 'tpl_duli', name: 'দুলি আক্তার', duty: 'শিক্ষক', order: 10, active: true },
];

function mapTeacherProfileDoc(id: string, data: Record<string, unknown>): TeacherProfile {
  return {
    id,
    name: String(data.name || ''),
    duty: String(data.duty || ''),
    assignedClassLabel: typeof data.assignedClassLabel === 'string' ? data.assignedClassLabel : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    order: typeof data.order === 'number' ? data.order : 99,
    active: data.active !== false,
    updatedBy: String(data.updatedBy || ''),
    updatedAt: (data.updatedAt as TeacherProfile['updatedAt']) ?? null,
  };
}

function sortTeacherProfiles(items: TeacherProfile[]): TeacherProfile[] {
  return items.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export async function listTeacherProfiles(workspaceId: string): Promise<TeacherProfile[]> {
  const path = `workspaces/${workspaceId}/teacherProfiles`;
  try {
    const snap = await fsGetDocs(query(collection(db, path), limit(100)));
    const items = snap.docs.map((d) => mapTeacherProfileDoc(d.id, d.data() as Record<string, unknown>));
    return sortTeacherProfiles(items);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export function subscribeTeacherProfiles(
  workspaceId: string,
  onData: (profiles: TeacherProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `workspaces/${workspaceId}/teacherProfiles`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapTeacherProfileDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(sortTeacherProfiles(items));
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function seedDefaultTeacherProfiles(
  workspaceId: string,
  updatedByUid: string
): Promise<number> {
  const path = `workspaces/${workspaceId}/teacherProfiles`;
  try {
    const batch = fsWriteBatch(db);
    for (const item of DEFAULT_TEACHER_PROFILES) {
      batch.set(doc(db, path, item.id), {
        name: sanitizeText(item.name, 120),
        duty: sanitizeText(item.duty, 120),
        assignedClassLabel: sanitizeText(item.assignedClassLabel || '', 80),
        phone: '',
        order: Math.max(0, Math.min(500, Math.round(item.order))),
        active: true,
        updatedBy: sanitizeText(updatedByUid, 128),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    recordUsageWrites(DEFAULT_TEACHER_PROFILES.length);
    return DEFAULT_TEACHER_PROFILES.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}

export async function saveTeacherProfile(
  workspaceId: string,
  updatedByUid: string,
  profileId: string | null,
  payload: TeacherProfilePayload
): Promise<string> {
  const id = (profileId || generateCleanId('tch')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/teacherProfiles/${id}`;
  const cleanName = sanitizeText(payload.name, 120);
  const cleanDuty = sanitizeText(payload.duty, 120);
  if (!cleanName || !cleanDuty) {
    throw new Error('শিক্ষকের নাম ও দায়িত্ব/পদবি আবশ্যক।');
  }
  try {
    await fsSetDoc(doc(db, path), {
      name: cleanName,
      duty: cleanDuty,
      assignedClassLabel: sanitizeText(payload.assignedClassLabel || '', 80),
      phone: sanitizeText(payload.phone || '', 25),
      order: Math.max(0, Math.min(500, Math.round(Number(payload.order) || 1))),
      active: payload.active !== false,
      updatedBy: sanitizeText(updatedByUid, 128),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'টিচার প্যানেল',
      locationEn: 'Teacher Panel',
      actionType: 'member',
      targetId: id,
      targetLabel: cleanName,
      summaryBn: `টিচার প্যানেল হালনাগাদ: ${cleanName} (${cleanDuty})`,
      summaryEn: `Updated teacher panel profile: ${cleanName}`,
      scope: 'academic',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function deleteTeacherProfile(workspaceId: string, profileId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/teacherProfiles/${profileId}`;
  try {
    await fsDeleteDoc(doc(db, path));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'টিচার প্যানেল',
      locationEn: 'Teacher Panel',
      actionType: 'member',
      targetId: profileId,
      summaryBn: 'টিচার প্যানেল থেকে একটি কার্ড সরানো হয়েছে',
      summaryEn: `Removed teacher panel profile ${profileId}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function mapMeetingNoteDoc(id: string, data: Record<string, unknown>): MeetingNote {
  const cat = data.category;
  const category: MeetingNoteCategory =
    cat === 'decision' || cat === 'task' ? cat : 'discussion';
  const status: MeetingNoteStatus = data.status === 'done' ? 'done' : 'open';
  return {
    id,
    title: String(data.title || ''),
    body: String(data.body || ''),
    category,
    status,
    authorUid: String(data.authorUid || ''),
    authorName: String(data.authorName || ''),
    createdAt: (data.createdAt as MeetingNote['createdAt']) ?? null,
    updatedAt: (data.updatedAt as MeetingNote['updatedAt']) ?? null,
  };
}

export async function listMeetingNotes(workspaceId: string): Promise<MeetingNote[]> {
  const path = `workspaces/${workspaceId}/meetingNotes`;
  try {
    const snap = await fsGetDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => mapMeetingNoteDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export function subscribeMeetingNotes(
  workspaceId: string,
  onData: (notes: MeetingNote[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `workspaces/${workspaceId}/meetingNotes`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapMeetingNoteDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function saveMeetingNote(
  workspaceId: string,
  author: { uid: string; name: string },
  existingNote: MeetingNote | null,
  payload: MeetingNotePayload
): Promise<string> {
  const id = (existingNote?.id || generateCleanId('mtg')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/meetingNotes/${id}`;
  const cleanTitle = sanitizeText(payload.title, 160);
  const cleanBody = sanitizeText(payload.body, 1500);
  const cleanCat: MeetingNoteCategory =
    payload.category === 'decision' || payload.category === 'task' ? payload.category : 'discussion';
  if (!cleanTitle) {
    throw new Error('আলোচ্য বিষয়ের শিরোনাম লিখুন।');
  }
  try {
    if (existingNote) {
      await fsUpdateDoc(doc(db, path), {
        title: cleanTitle,
        body: cleanBody,
        category: cleanCat,
        updatedAt: serverTimestamp(),
      });
    } else {
      await fsSetDoc(doc(db, path), {
        title: cleanTitle,
        body: cleanBody,
        category: cleanCat,
        status: 'open',
        authorUid: sanitizeText(author.uid, 128),
        authorName: sanitizeText(author.name || 'শিক্ষক', 120) || 'শিক্ষক',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function toggleMeetingNoteStatus(
  workspaceId: string,
  noteId: string,
  nextStatus: MeetingNoteStatus
): Promise<void> {
  const path = `workspaces/${workspaceId}/meetingNotes/${noteId}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMeetingNote(workspaceId: string, noteId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/meetingNotes/${noteId}`;
  try {
    await fsDeleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
