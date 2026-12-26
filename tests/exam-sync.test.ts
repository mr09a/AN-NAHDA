import { describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  areExamResultsEffectivelyEqual,
  computeDeltaCursorSinceMs,
  computeMaxServerTimestampMs,
  diffEditedSubjectIds,
  EXAM_DELTA_OVERLAP_MS,
  mergeExamResultRows,
  mergeSubjectMarksMap,
  recalculateMergedExamSummary,
} from '../src/lib/examSync';
import { dedupeExamResults } from '../src/lib/reportCard';
import type { ExamResult, ExamSubject, SubjectMarkEntry } from '../src/types/madrasa';

const ROOT = path.resolve(import.meta.dir, '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const makeSubj = (id: string, nameBn: string, order: number): ExamSubject => ({
  id,
  classId: 'class-6',
  nameBn,
  nameEn: id,
  writtenMarks: 100,
  mcqMarks: 0,
  oralPracticalMarks: 0,
  fullMarks: 100,
  passMarks: 33,
  order,
  updatedAt: null,
});

const mark = (total: number): SubjectMarkEntry => ({
  written: 0,
  mcq: 0,
  oral: 0,
  total,
  directTotal: true,
});

describe('Real-time multi-device exam result sync & atomic subject merge', () => {
  it('preserves Sir’s saved Math mark when Teacher B enters Arabic from a stale phone cache', () => {
    const serverMarks: Record<string, SubjectMarkEntry> = {
      math: mark(88),
      bangla: mark(74),
    };
    const teacherBIncoming: Record<string, SubjectMarkEntry> = {
      arabic: mark(91),
    };
    const merged = mergeSubjectMarksMap(serverMarks, teacherBIncoming, {
      changedSubjectIds: ['arabic'],
    });
    expect(merged.math?.total).toBe(88);
    expect(merged.bangla?.total).toBe(74);
    expect(merged.arabic?.total).toBe(91);
  });

  it('removes only the explicitly cleared subject while keeping all other server subjects intact', () => {
    const serverMarks: Record<string, SubjectMarkEntry> = {
      math: mark(80),
      arabic: mark(70),
    };
    const merged = mergeSubjectMarksMap(serverMarks, { math: mark(80) }, {
      changedSubjectIds: [],
      removedSubjectIds: ['arabic'],
    });
    expect(merged.math?.total).toBe(80);
    expect(merged.arabic).toBeUndefined();
  });

  it('uses snapshot diff fallback to avoid wiping concurrent subjects when explicit list is omitted', () => {
    const serverMarks: Record<string, SubjectMarkEntry> = {
      math: mark(90), // saved by Sir after Teacher B opened modal
      english: mark(65),
    };
    const teacherBInitial: Record<string, SubjectMarkEntry> = {
      english: mark(65),
    };
    const teacherBDraft: Record<string, SubjectMarkEntry> = {
      english: mark(72), // Teacher B only edited English
    };
    const merged = mergeSubjectMarksMap(serverMarks, teacherBDraft, {
      previousLocalMarks: teacherBInitial,
    });
    expect(merged.math?.total).toBe(90);
    expect(merged.english?.total).toBe(72);
  });

  it('diffEditedSubjectIds detects edited, added, and removed subjects accurately', () => {
    const diff = diffEditedSubjectIds(
      { math: mark(80), english: mark(50), oldSubj: mark(40) },
      { math: mark(80), english: mark(60), arabic: mark(95) }
    );
    expect(diff.changedIds.sort()).toEqual(['arabic', 'english']);
    expect(diff.removedIds).toEqual(['oldSubj']);
  });

  it('recomputes accurate totals, GPA, grade, and pass status across merged subjects', () => {
    const subjects = [makeSubj('math', 'গণিত', 1), makeSubj('arabic', 'আরবি', 2)];
    const summary = recalculateMergedExamSummary(subjects, {
      math: mark(80),
      arabic: mark(90),
    });
    expect(summary.totalObtained).toBe(170);
    expect(summary.totalFullMarks).toBe(200);
    expect(summary.passed).toBe(true);
    expect(summary.letterGrade).toBe('A+');
  });

  it('computes clock-skew-safe delta cursors strictly from confirmed server timestamps', () => {
    const t1 = { seconds: 1700001000, nanoseconds: 0 };
    const t2 = { seconds: 1700002500, nanoseconds: 0 };
    const maxMs = computeMaxServerTimestampMs([
      { updatedAt: null }, // pending local write must be ignored
      { updatedAt: t1 },
      { updatedAt: t2 },
    ]);
    expect(maxMs).toBe(1700002500 * 1000);
    expect(computeDeltaCursorSinceMs(maxMs)).toBe(maxMs - EXAM_DELTA_OVERLAP_MS);
    expect(computeDeltaCursorSinceMs(0)).toBe(0);
  });

  it('skips no-op writes when effective result data has not changed', () => {
    const base = {
      examYear: '2026',
      term: 'annual' as const,
      classId: 'class-6',
      marksBySubject: { math: mark(80), arabic: mark(90) },
      totalObtained: 170,
      totalFullMarks: 200,
      averagePercent: 85,
      gpa: 5,
      letterGrade: 'A+' as const,
      passed: true,
      published: false,
      meritPosition: null,
    };
    expect(areExamResultsEffectivelyEqual(base, base)).toBe(true);
    expect(
      areExamResultsEffectivelyEqual(base, {
        ...base,
        marksBySubject: { math: mark(81), arabic: mark(90) },
        totalObtained: 171,
      })
    ).toBe(false);
    expect(areExamResultsEffectivelyEqual(base, { ...base, published: true })).toBe(false);
  });

  it('wires bounded delta onSnapshot in App.tsx and atomic transactions in workspaceService.ts', () => {
    const scopedSyncSrc = readText('src/hooks/app/useAppScopedSync.ts');
    const deltaSrc = readText('src/hooks/app/useExamResultsLiveDelta.ts');
    expect(scopedSyncSrc).toContain('RESULTS_SYNC_TTL_MS');
    expect(deltaSrc).toContain('computeDeltaCursorSinceMs');
    expect(deltaSrc).toContain('computeMaxServerTimestampMs');
    expect(deltaSrc).toContain('isPageVisible');
    expect(deltaSrc).toContain("where('updatedAt', '>', sinceTs)");
    expect(deltaSrc).toContain('hasPendingWrites');

    const svcSrc = readText('src/lib/workspace/examResultsSave.ts');
    expect(svcSrc).toContain('mergeSubjectMarksMap');
    expect(svcSrc).toContain('areExamResultsEffectivelyEqual');
    expect(svcSrc).toContain('fsRunTransaction');

    const panelSrc = readText('src/components/v2/TeacherExamToolsPanel.tsx');
    expect(panelSrc).toContain('changedSubjectIds: p.isRemoval ? [] : [activeSubject.id]');

    const viewSrc = readText('src/components/ExamResultsView.tsx');
    expect(viewSrc).toContain('initialMarksSnapshotRef');
    expect(viewSrc).toContain('diffEditedSubjectIds');

    const parserSrc = readText('src/lib/v2/smartMarkListParser.ts');
    expect(parserSrc).toContain('changedSubjectIds: Array.from(bundle.changedSubjectIds)');
  });

  it('dedupeExamResults prefers fresh optimistic localSavedAtMs saves over older server docs', () => {
    const olderServer: ExamResult = {
      id: '2026_annual_stu1',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা 2026',
      studentId: 'stu1',
      classId: 'class-6',
      marksBySubject: { math: mark(70) },
      totalObtained: 70,
      totalFullMarks: 100,
      gpa: 4,
      letterGrade: 'A',
      passed: true,
      published: false,
      updatedBy: 'Teacher A',
      updatedAt: { seconds: 1700001000, nanoseconds: 0 },
    };
    const freshLocal: ExamResult = {
      ...olderServer,
      marksBySubject: { math: mark(70), arabic: mark(85) },
      totalObtained: 155,
      totalFullMarks: 200,
      updatedAt: null,
      localSavedAtMs: 1700002000 * 1000,
    };

    const deduped = dedupeExamResults([olderServer, freshLocal]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].marksBySubject.arabic?.total).toBe(85);
  });

  it('mergeExamResultRows blocks stale IndexedDB cache overwrites while accepting newer confirmed server writes', () => {
    const freshLocal: ExamResult = {
      id: '2026_annual_stu1',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা 2026',
      studentId: 'stu1',
      classId: 'class-6',
      marksBySubject: { math: mark(88) },
      totalObtained: 88,
      totalFullMarks: 100,
      gpa: 5,
      letterGrade: 'A+',
      passed: true,
      published: false,
      updatedBy: 'Sir',
      updatedAt: null,
      localSavedAtMs: 1700005000 * 1000,
    };
    const staleCache: ExamResult = {
      ...freshLocal,
      marksBySubject: {},
      totalObtained: 0,
      totalFullMarks: 0,
      localSavedAtMs: undefined,
      updatedAt: { seconds: 1700001000, nanoseconds: 0 },
    };
    const confirmedServer: ExamResult = {
      ...freshLocal,
      marksBySubject: { math: mark(88), arabic: mark(90) },
      totalObtained: 178,
      totalFullMarks: 200,
      localSavedAtMs: undefined,
      updatedAt: { seconds: 1700005005, nanoseconds: 0 },
    };

    const afterStale = mergeExamResultRows([freshLocal], [staleCache]);
    expect(afterStale[0].marksBySubject.math?.total).toBe(88);

    const afterServer = mergeExamResultRows(afterStale, [confirmedServer]);
    expect(afterServer[0].marksBySubject.math?.total).toBe(88);
    expect(afterServer[0].marksBySubject.arabic?.total).toBe(90);
  });

  it('enforces permanent reliability guards across batch saving, sync, reloads, and mark drafts', () => {
    const batchSrc = readText('src/lib/workspace/examResultsBatch.ts');
    const helpersSrc = readText('src/lib/workspace/examResultHelpers.ts');
    expect(helpersSrc).toContain('isTransientTxError');
    expect(batchSrc).toContain('failedEntries');
    expect(batchSrc).toContain('localSavedAtMs');
    expect(helpersSrc).toContain('deleteField()');

    const appHookSrc = `${readText('src/hooks/app/useAppScopedSync.ts')}\n${readText('src/hooks/app/useExamResultsLiveDelta.ts')}\n${readText('src/hooks/app/useAppUpdateChecks.ts')}\n${readText('src/hooks/app/useAppCoreSync.ts')}\n${readText('src/hooks/app/useAppState.ts')}`;
    expect(appHookSrc).toContain('mergeExamResultRows');
    expect(appHookSrc).toContain('[data-unsaved-work="true"]');
    expect(appHookSrc).toContain('loadErrorsCountRef.current > 0');
    expect(appHookSrc).toContain('examSubjectsLoaded');

    const viewSrc = readText('src/components/ExamResultsView.tsx');
    expect(viewSrc).toContain('subjectsLoaded = true');
    expect(viewSrc).not.toContain('saved\n        ? { ...saved }\n        : { written: 0, mcq: 0, oral: 0, total: 0 }');

    const panelSrc = readText('src/components/v2/TeacherExamToolsPanel.tsx');
    expect(panelSrc).toContain('annahda_bulk_draft_v1:');
    expect(panelSrc).toContain('data-unsaved-work={hasActiveUnsavedWork');

    const smartModalSrc = readText('src/components/v2/SmartListMarksModal.tsx');
    expect(smartModalSrc).toContain('wasOpenRef');
  });
});
