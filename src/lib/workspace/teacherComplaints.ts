// এই ফাইলটি সম্পূর্ণ বেনামি শিক্ষক অভিযোগ কেন্দ্র (teacherComplaints) পরিচালনা করে।
// গোপনীয়তার স্বার্থে কোনো লেখকের নাম, ইমেইল, UID বা অ্যাক্টিভিটি লগ কখনোই সংরক্ষণ করা হয় না।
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
import { buildAnonymousComplaintWriteData } from '../classChangeAccess';
import {
  fsSetDoc,
  fsUpdateDoc,
  generateCleanId,
  sanitizeText,
} from './firestoreCounted';
import type {
  TeacherComplaint,
  TeacherComplaintCategory,
  TeacherComplaintPayload,
  TeacherComplaintStatus,
} from '../../types/madrasa';

function mapComplaintDoc(id: string, data: Record<string, unknown>): TeacherComplaint {
  const rawCat = data.category;
  const category: TeacherComplaintCategory =
    rawCat === 'academic' ||
    rawCat === 'admin' ||
    rawCat === 'behavior' ||
    rawCat === 'environment'
      ? rawCat
      : 'other';

  const rawStatus = data.status;
  const status: TeacherComplaintStatus =
    rawStatus === 'reviewing' || rawStatus === 'resolved' ? rawStatus : 'open';

  return {
    id,
    category,
    subject: String(data.subject || ''),
    message: String(data.message || ''),
    status,
    adminReply: String(data.adminReply || ''),
    dateKey: String(data.dateKey || ''),
    repliedAt: (data.repliedAt as TeacherComplaint['repliedAt']) ?? null,
    createdAt: (data.createdAt as TeacherComplaint['createdAt']) ?? null,
    updatedAt: (data.updatedAt as TeacherComplaint['updatedAt']) ?? null,
  };
}

export function subscribeTeacherComplaints(
  workspaceId: string,
  onData: (rows: TeacherComplaint[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `workspaces/${workspaceId}/teacherComplaints`;
  const q = query(collection(db, path), orderBy('dateKey', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapComplaintDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

/**
 * Submits a strictly anonymous complaint.
 * IMPORTANT: Never writes authorUid, authorName, authorEmail, or activityLogs.
 */
export async function submitAnonymousComplaint(
  workspaceId: string,
  payload: TeacherComplaintPayload
): Promise<string> {
  const id = generateCleanId('cmp');
  const path = `workspaces/${workspaceId}/teacherComplaints/${id}`;
  const todayKey = new Date().toISOString().slice(0, 10);
  const cleanData = buildAnonymousComplaintWriteData(
    payload as TeacherComplaintPayload & Record<string, unknown>,
    todayKey
  );

  try {
    await fsSetDoc(doc(db, path), {
      ...cleanData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Intentionally NO logWorkspaceActivity call here to preserve true anonymity.
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

/**
 * Admin / Head Teacher official reply & status update.
 * Never records author identity or modifies original complaint text.
 */
export async function respondTeacherComplaint(
  workspaceId: string,
  complaintId: string,
  update: {
    status: TeacherComplaintStatus;
    adminReply: string;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/teacherComplaints/${complaintId}`;
  const cleanReply = sanitizeText(update.adminReply || '', 1500);
  const status: TeacherComplaintStatus =
    update.status === 'reviewing' || update.status === 'resolved'
      ? update.status
      : 'open';

  try {
    await fsUpdateDoc(doc(db, path), {
      status,
      adminReply: cleanReply,
      repliedAt: cleanReply || status !== 'open' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}
