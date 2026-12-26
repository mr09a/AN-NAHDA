import type { ExamResult, ExamSubject, SubjectMarkEntry } from '../types/madrasa';
import { timestampToMillis } from './calendar';
import { calculateStudentExamSummary } from './curriculum';
import { effectiveFullMarks, effectivePassMarks } from './reportCard';

/** Safety overlap when building delta queries so concurrent server commits are never missed. */
export const EXAM_DELTA_OVERLAP_MS = 5 * 60 * 1000;

/**
 * Computes the highest REAL server timestamp millis across rows.
 * Ignores null/undefined (pending local writes) so client clock skew
 * never advances the delta cursor past another teacher's writes.
 */
export function computeMaxServerTimestampMs(
  rows: ReadonlyArray<{ updatedAt?: unknown }>
): number {
  let maxMs = 0;
  for (const row of rows) {
    if (!row?.updatedAt) continue;
    const ms = timestampToMillis(row.updatedAt);
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
    }
  }
  return maxMs;
}

/**
 * Computes the `updatedAt > since` lower bound using the last confirmed
 * server cursor minus a safety overlap window.
 */
export function computeDeltaCursorSinceMs(
  lastServerCursorMs: number,
  overlapMs = EXAM_DELTA_OVERLAP_MS
): number {
  if (!Number.isFinite(lastServerCursorMs) || lastServerCursorMs <= 0) {
    return 0;
  }
  return Math.max(0, Math.floor(lastServerCursorMs - Math.max(0, overlapMs)));
}

function normalizeMarkEntry(entry: SubjectMarkEntry | undefined | null): SubjectMarkEntry | null {
  if (!entry || typeof entry !== 'object') return null;
  const written = Number(entry.written) || 0;
  const mcq = Number(entry.mcq) || 0;
  const oral = Number(entry.oral) || 0;
  const total = Number(entry.total) || 0;
  const directTotal = entry.directTotal === true;
  return directTotal
    ? { written, mcq, oral, total, directTotal: true }
    : { written, mcq, oral, total };
}

export function areMarkEntriesEqual(
  a: SubjectMarkEntry | undefined | null,
  b: SubjectMarkEntry | undefined | null
): boolean {
  const na = normalizeMarkEntry(a);
  const nb = normalizeMarkEntry(b);
  if (!na && !nb) return true;
  if (!na || !nb) return false;
  return (
    na.written === nb.written &&
    na.mcq === nb.mcq &&
    na.oral === nb.oral &&
    na.total === nb.total &&
    Boolean(na.directTotal) === Boolean(nb.directTotal)
  );
}

/**
 * Compares the initial draft snapshot with the submitted draft so we only
 * merge subjects the teacher actually edited or cleared.
 */
export function diffEditedSubjectIds(
  beforeMarks: Record<string, SubjectMarkEntry> | undefined | null,
  afterMarks: Record<string, SubjectMarkEntry> | undefined | null
): { changedIds: string[]; removedIds: string[] } {
  const before = beforeMarks || {};
  const after = afterMarks || {};
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changedIds: string[] = [];
  const removedIds: string[] = [];

  for (const key of allKeys) {
    const prev = before[key];
    const next = after[key];
    if (prev && !next) {
      removedIds.push(key);
    } else if (!prev && next) {
      changedIds.push(key);
    } else if (prev && next && !areMarkEntriesEqual(prev, next)) {
      changedIds.push(key);
    }
  }
  return { changedIds, removedIds };
}

/**
 * Merges incoming subject marks into the live server marks map WITHOUT ever
 * wiping untouched subjects that another teacher saved concurrently.
 */
export function mergeSubjectMarksMap(
  serverMarks: Record<string, SubjectMarkEntry> | undefined | null,
  incomingMarks: Record<string, SubjectMarkEntry> | undefined | null,
  options?: {
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
    previousLocalMarks?: Record<string, SubjectMarkEntry> | null;
  }
): Record<string, SubjectMarkEntry> {
  const merged: Record<string, SubjectMarkEntry> = {};
  if (serverMarks && typeof serverMarks === 'object') {
    for (const [subjId, val] of Object.entries(serverMarks)) {
      if (val && typeof val === 'object') {
        merged[subjId] = { ...val };
      }
    }
  }

  const incoming = incomingMarks || {};
  const hasExplicitLists =
    Array.isArray(options?.changedSubjectIds) || Array.isArray(options?.removedSubjectIds);

  if (hasExplicitLists) {
    const changed = options?.changedSubjectIds || [];
    const removed = options?.removedSubjectIds || [];
    for (const subjId of changed) {
      if (!subjId) continue;
      if (incoming[subjId]) {
        merged[subjId] = { ...incoming[subjId] };
      }
    }
    for (const subjId of removed) {
      if (!subjId) continue;
      delete merged[subjId];
    }
    return merged;
  }

  // Fallback when caller did not provide explicit subject lists:
  // If we have a previous local snapshot, only apply keys that differ from it.
  if (options?.previousLocalMarks) {
    const { changedIds, removedIds } = diffEditedSubjectIds(
      options.previousLocalMarks,
      incoming
    );
    for (const subjId of changedIds) {
      if (incoming[subjId]) merged[subjId] = { ...incoming[subjId] };
    }
    for (const subjId of removedIds) {
      delete merged[subjId];
    }
    return merged;
  }

  // Safest fallback when no snapshot exists: additive merge by subject id
  // (never delete a subject that exists on the server but is missing locally).
  for (const [subjId, val] of Object.entries(incoming)) {
    if (val && typeof val === 'object') {
      merged[subjId] = { ...val };
    }
  }
  return merged;
}

export function recalculateMergedExamSummary(
  classSubjects: ExamSubject[],
  mergedMarks: Record<string, SubjectMarkEntry>
) {
  const normalizedSubjects = classSubjects
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((subj) => {
      const full = effectiveFullMarks(subj);
      return {
        ...subj,
        fullMarks: full,
        passMarks: effectivePassMarks(full, subj.passMarks),
      };
    });
  return calculateStudentExamSummary(normalizedSubjects, mergedMarks);
}

/**
 * Checks whether two exam result records have identical effective data so we
 * can skip no-op Firestore writes and prevent spurious live pushes.
 */
export function areExamResultsEffectivelyEqual(
  serverDoc: Partial<ExamResult> | undefined | null,
  candidate: {
    examYear: string;
    term: string;
    classId: string;
    marksBySubject: Record<string, SubjectMarkEntry>;
    totalObtained: number;
    totalFullMarks: number;
    averagePercent: number;
    gpa: number;
    letterGrade: string;
    passed: boolean;
    published: boolean;
    meritPosition: number | null;
  }
): boolean {
  if (!serverDoc) return false;
  if (
    String(serverDoc.examYear || '') !== String(candidate.examYear || '') ||
    String(serverDoc.term || 'annual') !== String(candidate.term || 'annual') ||
    String(serverDoc.classId || '') !== String(candidate.classId || '') ||
    Number(serverDoc.totalObtained ?? -1) !== Number(candidate.totalObtained) ||
    Number(serverDoc.totalFullMarks ?? -1) !== Number(candidate.totalFullMarks) ||
    Number(serverDoc.averagePercent ?? -1) !== Number(candidate.averagePercent) ||
    Number(serverDoc.gpa ?? -1) !== Number(candidate.gpa) ||
    String(serverDoc.letterGrade || '') !== String(candidate.letterGrade) ||
    Boolean(serverDoc.passed) !== Boolean(candidate.passed) ||
    Boolean(serverDoc.published) !== Boolean(candidate.published) ||
    (serverDoc.meritPosition ?? null) !== (candidate.meritPosition ?? null)
  ) {
    return false;
  }

  const prevMarks = serverDoc.marksBySubject || {};
  const nextMarks = candidate.marksBySubject || {};
  const prevKeys = Object.keys(prevMarks);
  const nextKeys = Object.keys(nextMarks);
  if (prevKeys.length !== nextKeys.length) return false;
  for (const key of nextKeys) {
    if (!areMarkEntriesEqual(prevMarks[key], nextMarks[key])) {
      return false;
    }
  }
  return true;
}

/**
 * Safely merges incoming exam result rows into current React state without letting
 * an older IndexedDB cache snapshot overwrite a freshly committed local optimistic
 * write (`localSavedAtMs` set while `updatedAt` is still null). Confirmed server
 * timestamps (`updatedAt` > 0) replace equal or older records cleanly.
 */
export function mergeExamResultRows(
  prevRows: ExamResult[],
  incomingRows: ExamResult[],
  options?: { preferIncomingConfirmed?: boolean }
): ExamResult[] {
  if (!incomingRows || incomingRows.length === 0) return prevRows;
  const preferConfirmed = options?.preferIncomingConfirmed ?? true;
  const byId = new Map<string, number>();
  const next = prevRows.slice();
  for (let i = 0; i < next.length; i += 1) {
    byId.set(next[i].id, i);
  }

  for (const inc of incomingRows) {
    const idx = byId.get(inc.id);
    if (idx === undefined) {
      byId.set(inc.id, next.length);
      next.push(inc);
      continue;
    }
    const existing = next[idx];
    const incServerMs = inc.updatedAt ? timestampToMillis(inc.updatedAt) : 0;
    const prevServerMs = existing.updatedAt ? timestampToMillis(existing.updatedAt) : 0;
    const incLocalMs = typeof inc.localSavedAtMs === 'number' ? inc.localSavedAtMs : 0;
    const prevLocalMs = typeof existing.localSavedAtMs === 'number' ? existing.localSavedAtMs : 0;

    // Never let an un-confirmed/stale cache read downgrade a newer optimistic local save
    if (prevLocalMs > 0 && incLocalMs === 0) {
      // Wait: if incoming is a fresh confirmed server snapshot (and we want confirmed server state)
      // ONLY replace if server timestamp >= prevLocalMs - 10s OR incoming actually contains all prev subjects.
      const prevKeys = Object.keys(existing.marksBySubject || {});
      const incMarks = inc.marksBySubject || {};
      const keepsAllLocalMarks = prevKeys.every((k) =>
        areMarkEntriesEqual(existing.marksBySubject?.[k], incMarks[k])
      );
      if (preferConfirmed && incServerMs > 0 && (keepsAllLocalMarks || incServerMs >= prevLocalMs - 10_000)) {
        next[idx] = inc;
      }
      continue;
    }

    if (incLocalMs > 0 && prevLocalMs > 0 && incLocalMs < prevLocalMs) {
      continue;
    }

    if (incServerMs > 0 && prevServerMs > 0 && incServerMs < prevServerMs) {
      continue;
    }

    next[idx] = inc;
  }

  return next;
}
